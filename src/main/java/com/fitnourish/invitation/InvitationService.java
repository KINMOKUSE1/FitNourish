package com.fitnourish.invitation;

import com.fitnourish.auth.Account;
import com.fitnourish.auth.AccountRepository;
import com.fitnourish.common.Access;
import com.fitnourish.common.ApiException;
import com.fitnourish.common.Ids;
import com.fitnourish.common.Roles;
import com.fitnourish.relationship.CoachingRelationship;
import com.fitnourish.relationship.RelationshipRepository;
import com.fitnourish.relationship.RelationshipService;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * 一次性邀请与指导关系建立（AC-INV-01 / AC-INV-02）。
 * 并发唯一性按 ADR-002 方案 A：活动态唯一约束 + 事务守卫 + 终态置 NULL 释放；冲突映射 409。
 */
@Service
public class InvitationService {
    public static final String PENDING = "PENDING";
    public static final String ACCEPTED = "ACCEPTED";
    public static final String EXPIRED = "EXPIRED";
    public static final String REVOKED = "REVOKED";

    private final InvitationRepository invitations;
    private final AccountRepository accounts;
    private final RelationshipRepository relationships;
    private final RelationshipService relationshipService;

    public InvitationService(InvitationRepository invitations, AccountRepository accounts,
                             RelationshipRepository relationships, RelationshipService relationshipService) {
        this.invitations = invitations;
        this.accounts = accounts;
        this.relationships = relationships;
        this.relationshipService = relationshipService;
    }

    @Transactional
    public Map<String, Object> create(Account coach, Map<String, Object> body) {
        Access.requireRole(coach, Roles.COACH);
        String studentUsername = str(body.get("studentUsername"));
        if (studentUsername == null || studentUsername.isBlank()) {
            throw new ApiException(400, "VALIDATION", "学员用户名不能为空");
        }
        studentUsername = studentUsername.trim();
        Account student = accounts.findByUsername(studentUsername)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "学员账号不存在"));
        if (!Roles.STUDENT.equals(student.role)) {
            throw new ApiException(422, "VALIDATION", "指定账号不是学员");
        }
        // 过期邀请归入终态并释放活动唯一性（PENDING → EXPIRED）
        LocalDateTime now = LocalDateTime.now();
        for (Invitation pending : invitations.findByStudentUsernameOrderByCreatedAtDesc(studentUsername)) {
            if (PENDING.equals(pending.status) && (pending.expiresAt == null || !pending.expiresAt.isAfter(now))) {
                pending.status = EXPIRED;
                pending.activeStudent = null;
                invitations.saveAndFlush(pending);
            }
        }
        // 已有 ACTIVE 关系不阻止生成邀请：一次性邀请正是换教练通道（方案 A）
        if (invitations.findFirstByActiveStudentAndStatus(studentUsername, PENDING).isPresent()) {
            throw new ApiException(409, "INVITATION_CONFLICT", "该学员已有待接受邀请");
        }
        int days = body.get("expiresInDays") == null ? 7 : integer(body.get("expiresInDays"));
        if (days < 1 || days > 30) {
            throw new ApiException(400, "VALIDATION", "有效期须在 1 到 30 天之间");
        }
        String token = UUID.randomUUID().toString().replace("-", "");
        Invitation invitation = new Invitation();
        invitation.id = Ids.next("INV");
        invitation.coachId = coach.id;
        invitation.studentUsername = studentUsername;
        invitation.tokenHash = sha256(token);
        invitation.status = PENDING;
        invitation.activeStudent = studentUsername;
        invitation.expiresAt = LocalDateTime.now().plusDays(days);
        invitation.createdAt = LocalDateTime.now();
        try {
            invitations.saveAndFlush(invitation);
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(409, "INVITATION_CONFLICT", "该学员已有待接受邀请");
        }
        return view(invitation, token);
    }

    @Transactional
    public Map<String, Object> accept(Account student, String token) {
        Access.requireRole(student, Roles.STUDENT);
        if (token == null || token.isBlank()) {
            throw new ApiException(400, "VALIDATION", "邀请令牌不能为空");
        }
        Invitation invitation = invitations.findByTokenHash(sha256(token.trim()))
                .orElseThrow(() -> new ApiException(404, "INVITATION_NOT_FOUND", "邀请不存在"));
        if (!PENDING.equals(invitation.status)
                || invitation.expiresAt == null || !invitation.expiresAt.isAfter(LocalDateTime.now())) {
            throw new ApiException(409, "INVITATION_NOT_PENDING", "邀请已接受、过期或撤销");
        }
        if (!student.username.equals(invitation.studentUsername)) {
            throw new ApiException(403, "FORBIDDEN", "邀请不属于当前学员");
        }
        try {
            CoachingRelationship replaced = relationshipService.activeForStudent(student.id);
            String replacedId = null;
            if (replaced != null) {
                replaced.status = RelationshipService.REPLACED;
                replaced.activeStudent = null;
                replaced.replaceReason = "通过一次性邀请更换负责教练";
                replaced.endedAt = LocalDateTime.now();
                relationships.saveAndFlush(replaced);
                replacedId = replaced.id;
            }
            CoachingRelationship relation = new CoachingRelationship();
            relation.id = Ids.next("REL");
            relation.coachId = invitation.coachId;
            relation.studentId = student.id;
            relation.status = RelationshipService.ACTIVE;
            relation.activeStudent = student.id;
            relation.invitationId = invitation.id;
            relation.createdAt = LocalDateTime.now();
            relationships.saveAndFlush(relation);

            invitation.status = ACCEPTED;
            invitation.activeStudent = null;
            invitation.acceptedAt = LocalDateTime.now();
            invitations.saveAndFlush(invitation);

            Map<String, Object> body = new LinkedHashMap<>();
            body.put("relationshipId", relation.id);
            body.put("coachId", relation.coachId);
            body.put("studentId", relation.studentId);
            body.put("status", relation.status);
            body.put("replacedRelationshipId", replacedId);
            body.put("invitationId", invitation.id);
            return body;
        } catch (DataIntegrityViolationException ex) {
            throw new ApiException(409, "INVITATION_CONFLICT", "并发邀请或指导关系冲突");
        }
    }

    @Transactional
    public Map<String, Object> revoke(Account coach, String id) {
        Access.requireRole(coach, Roles.COACH);
        Invitation invitation = invitations.findById(id)
                .orElseThrow(() -> new ApiException(404, "INVITATION_NOT_FOUND", "邀请不存在"));
        if (!invitation.coachId.equals(coach.id)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
        if (!PENDING.equals(invitation.status)) {
            throw new ApiException(409, "INVITATION_NOT_PENDING", "邀请已非待接受状态");
        }
        invitation.status = REVOKED;
        invitation.activeStudent = null;
        invitations.saveAndFlush(invitation);
        return view(invitation, null);
    }

    public List<Map<String, Object>> ofCoach(Account coach) {
        Access.requireRole(coach, Roles.COACH);
        return invitations.findByCoachIdOrderByCreatedAtDesc(coach.id).stream()
                .map(i -> view(i, null)).toList();
    }

    public List<Map<String, Object>> ofStudent(Account student) {
        Access.requireRole(student, Roles.STUDENT);
        return invitations.findByStudentUsernameOrderByCreatedAtDesc(student.username).stream()
                .map(i -> view(i, null)).toList();
    }

    public static Map<String, Object> view(Invitation invitation, String token) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", invitation.id);
        body.put("coachId", invitation.coachId);
        body.put("studentUsername", invitation.studentUsername);
        body.put("status", invitation.status);
        body.put("expiresAt", invitation.expiresAt);
        body.put("acceptedAt", invitation.acceptedAt);
        body.put("createdAt", invitation.createdAt);
        if (token != null) {
            body.put("token", token);
        }
        return body;
    }

    private static String sha256(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] hash = digest.digest(value.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : hash) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException(ex);
        }
    }

    private static String str(Object value) { return value == null ? null : String.valueOf(value); }
    private static Integer integer(Object value) {
        if (value instanceof Number n) return n.intValue();
        if (value instanceof String s) {
            try { return Integer.parseInt(s.trim()); } catch (NumberFormatException ignored) { return null; }
        }
        return null;
    }
}
