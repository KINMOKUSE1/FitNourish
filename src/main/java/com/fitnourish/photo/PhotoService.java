package com.fitnourish.photo;

import com.fitnourish.auth.Account;
import com.fitnourish.auth.AccountRepository;
import com.fitnourish.common.Access;
import com.fitnourish.common.ApiException;
import com.fitnourish.common.Ids;
import com.fitnourish.common.Roles;
import com.fitnourish.relationship.RelationshipService;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * 进度照片逐张显式授权与对比（AC-PHOTO-01 / AC-PHOTO-02）。
 * 并发控制严格按 ADR-002 方案 A：数据库唯一约束 photo_grants(photo_id, granted_to_id) + 事务守卫，
 * 唯一冲突映射 409 PHOTO_GRANT_CONFLICT；不使用应用层锁。
 */
@Service
public class PhotoService {
    public static final String GRANTED = "GRANTED";
    public static final String REVOKED = "REVOKED";

    private final ProgressPhotoRepository photos;
    private final PhotoGrantRepository grants;
    private final AccountRepository accounts;
    private final RelationshipService relationships;

    public PhotoService(ProgressPhotoRepository photos, PhotoGrantRepository grants,
                        AccountRepository accounts, RelationshipService relationships) {
        this.photos = photos;
        this.grants = grants;
        this.accounts = accounts;
        this.relationships = relationships;
    }

    @Transactional
    public Map<String, Object> upload(Account me, LocalDate recordDate, String storageKey) {
        Access.requireRole(me, Roles.STUDENT);
        String key = storageKey == null ? "" : storageKey.trim();
        if (key.isEmpty()) {
            throw new ApiException(400, "VALIDATION", "照片存储标识不能为空");
        }
        ProgressPhoto photo = new ProgressPhoto();
        photo.id = Ids.next("PH");
        photo.studentId = me.id;
        photo.recordDate = recordDate == null ? LocalDate.now() : recordDate;
        photo.storageKey = key;
        photo.createdAt = LocalDateTime.now();
        photos.save(photo);
        return view(photo, true);
    }

    public List<Map<String, Object>> myPhotos(Account me) {
        Access.requireRole(me, Roles.STUDENT);
        return photos.findByStudentIdOrderByRecordDateAscCreatedAtAsc(me.id).stream()
                .map(p -> view(p, true)).toList();
    }

    @Transactional
    public Map<String, Object> grant(Account me, String photoId, String grantedToId) {
        Access.requireRole(me, Roles.STUDENT);
        ProgressPhoto photo = ownedPhoto(me, photoId);
        if (grantedToId == null || grantedToId.isBlank()) {
            throw new ApiException(400, "VALIDATION", "被授权教练不能为空");
        }
        Account target = accounts.findById(grantedToId)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "教练账号不存在"));
        if (!Roles.COACH.equals(target.role)) {
            throw new ApiException(422, "VALIDATION", "指定账号不是教练");
        }
        PhotoGrant existing = grants.findFirstByPhotoIdAndGrantedToId(photo.id, grantedToId).orElse(null);
        if (existing != null) {
            if (!GRANTED.equals(existing.status)) {
                existing.status = GRANTED;
                existing.grantedAt = LocalDateTime.now();
                existing.revokedAt = null;
                try {
                    grants.saveAndFlush(existing);
                } catch (DataIntegrityViolationException e) {
                    throw new ApiException(409, "PHOTO_GRANT_CONFLICT", "并发授权冲突，请重试");
                }
            }
            return grantView(existing);
        }
        PhotoGrant grant = new PhotoGrant();
        grant.id = Ids.next("PG");
        grant.photoId = photo.id;
        grant.grantedToId = grantedToId;
        grant.status = GRANTED;
        grant.grantedAt = LocalDateTime.now();
        grant.createdAt = LocalDateTime.now();
        try {
            grants.saveAndFlush(grant);
        } catch (DataIntegrityViolationException e) {
            throw new ApiException(409, "PHOTO_GRANT_CONFLICT", "并发授权冲突，请重试");
        }
        return grantView(grant);
    }

    @Transactional
    public Map<String, Object> revoke(Account me, String photoId, String grantedToId) {
        Access.requireRole(me, Roles.STUDENT);
        ownedPhoto(me, photoId);
        PhotoGrant grant = grants.findFirstByPhotoIdAndGrantedToId(photoId, grantedToId)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "授权记录不存在"));
        if (GRANTED.equals(grant.status)) {
            grant.status = REVOKED;
            grant.revokedAt = LocalDateTime.now();
            grants.saveAndFlush(grant);
        }
        return grantView(grant);
    }

    public List<Map<String, Object>> grantsOf(Account me, String photoId) {
        Access.requireRole(me, Roles.STUDENT);
        ownedPhoto(me, photoId);
        return grants.findByPhotoIdOrderByCreatedAtAsc(photoId).stream()
                .map(PhotoService::grantView).toList();
    }

    public Map<String, Object> photo(Account me, String photoId) {
        if (Roles.ADMIN.equals(me.role)) {
            throw new ApiException(403, "FORBIDDEN", "管理员无权查看进度照片");
        }
        ProgressPhoto photo = photos.findById(photoId)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "照片不存在"));
        if (Roles.STUDENT.equals(me.role)) {
            if (!photo.studentId.equals(me.id)) {
                throw new ApiException(403, "FORBIDDEN", "权限不足");
            }
            return view(photo, true);
        }
        boolean granted = grants.findFirstByPhotoIdAndGrantedToId(photo.id, me.id)
                .filter(g -> GRANTED.equals(g.status)).isPresent();
        if (!granted) {
            throw new ApiException(403, "FORBIDDEN", "该照片未授权给当前教练");
        }
        return view(photo, true);
    }

    public Map<String, Object> compare(Account me, String studentId, LocalDate from, LocalDate to) {
        if (Roles.ADMIN.equals(me.role)) {
            throw new ApiException(403, "FORBIDDEN", "管理员无权查看进度照片");
        }
        if (studentId == null || studentId.isBlank()) {
            throw new ApiException(400, "VALIDATION", "学员编号不能为空");
        }
        boolean studentViewer = Roles.STUDENT.equals(me.role);
        Set<String> grantedPhotoIds = Set.of();
        if (studentViewer) {
            if (!me.id.equals(studentId)) {
                throw new ApiException(403, "FORBIDDEN", "权限不足");
            }
        } else {
            // AC-PHOTO-01：仅负责教练可对比，且仍须逐张显式授权
            relationships.requireActiveCoach(me, studentId);
            grantedPhotoIds = grants.findByGrantedToIdAndStatusOrderByCreatedAtAsc(me.id, GRANTED).stream()
                    .map(g -> g.photoId).collect(Collectors.toSet());
        }
        final Set<String> grantedIds = grantedPhotoIds;
        List<Map<String, Object>> list = photos.findByStudentIdOrderByRecordDateAscCreatedAtAsc(studentId).stream()
                .filter(p -> from == null || !p.recordDate.isBefore(from))
                .filter(p -> to == null || !p.recordDate.isAfter(to))
                .filter(p -> studentViewer || grantedIds.contains(p.id))
                .map(p -> view(p, studentViewer || grantedIds.contains(p.id)))
                .toList();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("studentId", studentId);
        body.put("photos", list);
        return body;
    }

    private ProgressPhoto ownedPhoto(Account me, String photoId) {
        ProgressPhoto photo = photos.findById(photoId)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "照片不存在"));
        if (!photo.studentId.equals(me.id)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
        return photo;
    }

    private static Map<String, Object> view(ProgressPhoto photo, boolean granted) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", photo.id);
        body.put("studentId", photo.studentId);
        body.put("recordDate", photo.recordDate);
        body.put("storageKey", photo.storageKey);
        body.put("createdAt", photo.createdAt);
        body.put("granted", granted);
        return body;
    }

    private static Map<String, Object> grantView(PhotoGrant grant) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", grant.id);
        body.put("photoId", grant.photoId);
        body.put("grantedToId", grant.grantedToId);
        body.put("status", grant.status);
        body.put("grantedAt", grant.grantedAt);
        body.put("revokedAt", grant.revokedAt);
        return body;
    }
}
