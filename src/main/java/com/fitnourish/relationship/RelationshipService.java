package com.fitnourish.relationship;

import com.fitnourish.auth.Account;
import com.fitnourish.auth.AccountRepository;
import com.fitnourish.common.Access;
import com.fitnourish.common.ApiException;
import com.fitnourish.common.Ids;
import com.fitnourish.common.Roles;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class RelationshipService {
    public static final String ACTIVE = "ACTIVE";
    public static final String ENDED = "ENDED";
    public static final String REPLACED = "REPLACED";

    private final RelationshipRepository relationships;
    private final AccountRepository accounts;

    public RelationshipService(RelationshipRepository relationships, AccountRepository accounts) {
        this.relationships = relationships;
        this.accounts = accounts;
    }

    /**
     * 演示最小假设：管理员建立关系，每名学员最多 1 条 ACTIVE 关系。
     * 规格中的“建立方式待确认”未被改变，这里只是可执行的最小规则。
     */
    @Transactional
    public Map<String, Object> establish(Account admin, String coachId, String studentId) {
        Access.requireRole(admin, Roles.ADMIN);
        Account coach = accounts.findById(coachId)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "教练账号不存在"));
        Account student = accounts.findById(studentId)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "学员账号不存在"));
        if (!Roles.COACH.equals(coach.role)) {
            throw new ApiException(422, "VALIDATION", "指定账号不是教练");
        }
        if (!Roles.STUDENT.equals(student.role)) {
            throw new ApiException(422, "VALIDATION", "指定账号不是学员");
        }
        if (relationships.findFirstByStudentIdAndStatusOrderByCreatedAtDesc(studentId, ACTIVE).isPresent()
                || relationships.findFirstByCoachIdAndStudentIdAndStatusOrderByCreatedAtDesc(coachId, studentId, ACTIVE).isPresent()) {
            throw new ApiException(409, "CONFLICT", "指导关系已存在");
        }
        CoachingRelationship relation = new CoachingRelationship();
        relation.id = Ids.next("REL");
        relation.coachId = coachId;
        relation.studentId = studentId;
        relation.status = ACTIVE;
        relation.activeStudent = studentId;
        relation.createdAt = LocalDateTime.now();
        relationships.save(relation);
        return view(relation);
    }

    @Transactional
    public Map<String, Object> end(Account coach, String id) {
        Access.requireRole(coach, Roles.COACH);
        CoachingRelationship relation = relationships.findById(id)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "指导关系不存在"));
        if (!relation.coachId.equals(coach.id)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
        if (!ACTIVE.equals(relation.status)) {
            throw new ApiException(409, "CONFLICT", "指导关系已结束");
        }
        relation.status = ENDED;
        relation.activeStudent = null;
        relation.endedAt = LocalDateTime.now();
        relationships.save(relation);
        return view(relation);
    }

    public List<Map<String, Object>> studentsOf(Account coach) {
        Access.requireRole(coach, Roles.COACH);
        return relationships.findByCoachIdAndStatusOrderByCreatedAtAsc(coach.id, ACTIVE).stream()
                .map(r -> {
                    Account account = accounts.findById(r.studentId).orElse(null);
                    if (account == null) return null;
                    Map<String, Object> summary = accountSummary(account);
                    summary.put("relationshipId", r.id);
                    return summary;
                })
                .filter(java.util.Objects::nonNull)
                .toList();
    }

    public Map<String, Object> coachOf(Account student) {
        Access.requireRole(student, Roles.STUDENT);
        CoachingRelationship relation = activeForStudent(student.id);
        Map<String, Object> body = new LinkedHashMap<>();
        if (relation == null) {
            body.put("coach", null);
            return body;
        }
        Account coach = accounts.findById(relation.coachId).orElse(null);
        body.put("coach", coach == null ? null : accountSummary(coach));
        return body;
    }

    public CoachingRelationship activeForStudent(String studentId) {
        return relationships.findFirstByStudentIdAndStatusOrderByCreatedAtDesc(studentId, ACTIVE).orElse(null);
    }

    public boolean isActiveCoachOf(String coachId, String studentId) {
        return relationships.findFirstByCoachIdAndStudentIdAndStatusOrderByCreatedAtDesc(
                coachId, studentId, ACTIVE).isPresent();
    }

    public boolean wasCoachOf(String coachId, String studentId) {
        return !relationships.findByCoachIdAndStudentId(coachId, studentId).isEmpty();
    }

    public void requireActiveCoach(Account account, String studentId) {
        Access.requireRole(account, Roles.COACH);
        if (!isActiveCoachOf(account.id, studentId)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
    }

    public void requireHistoricalCoach(Account account, String studentId) {
        Access.requireRole(account, Roles.COACH);
        if (!wasCoachOf(account.id, studentId)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
    }

    /** 方案 A：新教练只读全部历史、旧教练只读关系结束前历史；写操作仍须 ACTIVE 关系。 */
    public boolean canReadHistoryOf(String coachId, String studentId) {
        return isActiveCoachOf(coachId, studentId) || wasCoachOf(coachId, studentId);
    }

    public void requireHistoryReader(Account account, String studentId) {
        Access.requireRole(account, Roles.COACH);
        if (!canReadHistoryOf(account.id, studentId)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
    }

    public void requireActiveRelationshipOrThrow(String coachId, String studentId) {
        if (!isActiveCoachOf(coachId, studentId)) {
            throw new ApiException(409, "RELATION_ENDED", "指导关系已结束");
        }
    }

    public static Map<String, Object> view(CoachingRelationship relation) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", relation.id);
        body.put("coachId", relation.coachId);
        body.put("studentId", relation.studentId);
        body.put("status", relation.status);
        body.put("createdAt", relation.createdAt);
        body.put("endedAt", relation.endedAt);
        body.put("invitationId", relation.invitationId);
        body.put("replaceReason", relation.replaceReason);
        return body;
    }

    private static Map<String, Object> accountSummary(Account account) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", account.id);
        body.put("username", account.username);
        body.put("displayName", account.displayName);
        return body;
    }
}
