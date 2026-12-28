package com.fitnourish.profile;

import com.fitnourish.auth.Account;
import com.fitnourish.common.Access;
import com.fitnourish.common.ApiException;
import com.fitnourish.common.Ids;
import com.fitnourish.common.Roles;
import com.fitnourish.relationship.RelationshipService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class ProfileService {
    private final StudentProfileRepository studentProfiles;
    private final CoachProfileRepository coachProfiles;
    private final RelationshipService relationships;

    public ProfileService(StudentProfileRepository studentProfiles,
                          CoachProfileRepository coachProfiles,
                          RelationshipService relationships) {
        this.studentProfiles = studentProfiles;
        this.coachProfiles = coachProfiles;
        this.relationships = relationships;
    }

    @Transactional
    public Map<String, Object> saveStudent(Account me, String targetId, Map<String, Object> body) {
        Access.requireRole(me, Roles.STUDENT);
        Access.requireSelf(me, targetId);

        String goal = str(body.get("goal"));
        String experience = str(body.get("experience"));
        Integer sessions = integer(body.get("sessionsPerWeek"));
        String equipment = str(body.get("equipment"));

        List<String> missing = new ArrayList<>();
        if (goal == null || goal.isBlank()) missing.add("训练目标");
        if (experience == null || experience.isBlank()) missing.add("训练经验");
        if (sessions == null || sessions <= 0) missing.add("每周可训练次数");
        if (equipment == null || equipment.isBlank()) missing.add("可用器械");
        if (!missing.isEmpty()) {
            throw new ApiException(422, "VALIDATION", "缺少必填字段: " + String.join("、", missing));
        }

        StudentProfile profile = studentProfiles.findByStudentId(targetId).orElseGet(() -> {
            StudentProfile p = new StudentProfile();
            p.id = Ids.next("SP");
            p.studentId = targetId;
            return p;
        });
        profile.goal = goal.trim();
        profile.experience = experience.trim();
        profile.sessionsPerWeek = sessions;
        profile.equipment = equipment.trim();
        profile.updatedAt = LocalDateTime.now();
        studentProfiles.save(profile);
        return studentView(profile);
    }

    public Map<String, Object> getStudent(Account me, String studentId) {
        if (Roles.STUDENT.equals(me.role)) {
            Access.requireSelf(me, studentId);
        } else if (Roles.COACH.equals(me.role)) {
            // 方案 A：新教练只读全部历史、旧教练只读历史；档案写操作仅限学员本人
            relationships.requireHistoryReader(me, studentId);
        } else {
            throw new ApiException(403, "FORBIDDEN", "管理员无权访问学员档案");
        }
        StudentProfile profile = studentProfiles.findByStudentId(studentId)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "档案尚未完善"));
        return studentView(profile);
    }

    public Map<String, Object> myStudent(Account me) {
        Access.requireRole(me, Roles.STUDENT);
        StudentProfile profile = studentProfiles.findByStudentId(me.id)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "档案尚未完善"));
        return studentView(profile);
    }

    @Transactional
    public void saveCoach(Account me, Map<String, Object> body) {
        Access.requireRole(me, Roles.COACH);
        String displayName = str(body.get("displayName"));
        String bio = str(body.get("bio"));
        if (displayName == null || displayName.isBlank()) {
            throw new ApiException(422, "VALIDATION", "显示名不能为空");
        }
        CoachProfile profile = coachProfiles.findByCoachId(me.id).orElseGet(() -> {
            CoachProfile p = new CoachProfile();
            p.id = Ids.next("CP");
            p.coachId = me.id;
            return p;
        });
        profile.displayName = displayName.trim();
        profile.bio = bio == null ? "" : bio.trim();
        profile.updatedAt = LocalDateTime.now();
        coachProfiles.save(profile);
    }

    public Map<String, Object> myCoach(Account me) {
        Access.requireRole(me, Roles.COACH);
        CoachProfile profile = coachProfiles.findByCoachId(me.id)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "教练资料不存在"));
        return coachView(profile);
    }

    public static Map<String, Object> studentView(StudentProfile profile) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("goal", profile.goal);
        body.put("experience", profile.experience);
        body.put("sessionsPerWeek", profile.sessionsPerWeek);
        body.put("equipment", profile.equipment);
        return body;
    }

    public static Map<String, Object> coachView(CoachProfile profile) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("displayName", profile.displayName);
        body.put("bio", profile.bio);
        return body;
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
