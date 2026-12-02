package com.fitnourish.relationship;

import com.fitnourish.auth.SessionStore;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * T04 演示级指导关系控制器：只实现"生效/已结束"状态与列表的授权读取契约。
 * 不实现建立/结束流程——关系门禁未定，真实 AC-02-05/06 验收未通过。
 */
@RestController
public class RelationshipController {

    private final RelationshipStore store;
    private final SessionStore sessions;

    public RelationshipController(RelationshipStore store, SessionStore sessions) {
        this.store = store;
        this.sessions = sessions;
    }

    /** AC-02-05 读取契约: 教练的生效负责学员列表 */
    @GetMapping("/api/relationships/coach/me/students")
    public ResponseEntity<Map<String, Object>> myStudents(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token) {
        String role = roleOf(token);
        if (!"教练".equals(role)) {
            return ResponseEntity.status(403).body(Map.of("error", "权限不足"));
        }
        List<String> students = store.activeStudentsOf(usernameOf(token));
        return ResponseEntity.ok().body(Map.of("students", students));
    }

    /** AC-02-05 读取契约: 学员可见的生效负责教练 */
    @GetMapping("/api/relationships/student/me/coach")
    public ResponseEntity<Map<String, Object>> myCoach(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token) {
        String role = roleOf(token);
        if (!"学员".equals(role)) {
            return ResponseEntity.status(403).body(Map.of("error", "权限不足"));
        }
        List<String> coaches = store.activeCoachesOf(usernameOf(token));
        return ResponseEntity.ok().body(Map.of("coaches", coaches));
    }

    /** AC-02-06 历史契约: 授权查询关系状态（含已结束） */
    @GetMapping("/api/relationships/{coach}/{student}")
    public ResponseEntity<Map<String, Object>> relation(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token,
            @PathVariable String coach, @PathVariable String student) {
        String role = roleOf(token);
        String me = usernameOf(token);
        // 仅关系双方本人或管理员可读；其他教练不可读（C-002 不可访问 T-001 关系）
        boolean allowed = "管理员".equals(role) || me.equals(coach) || me.equals(student);
        if (!allowed) {
            return ResponseEntity.status(403).body(Map.of("error", "权限不足"));
        }
        RelationshipStore.Relation r = store.find(coach, student);
        if (r == null) {
            return ResponseEntity.status(404).body(Map.of("error", "关系不存在"));
        }
        return ResponseEntity.ok().body(Map.of(
                "coach", r.coach, "student", r.student, "status", r.status, "createdAt", r.createdAt));
    }

    private String tokenOf(String token) {
        return token == null ? null : (token.startsWith("Bearer ") ? token.substring(7) : token);
    }
    private String roleOf(String token) { return sessions.roleOf(tokenOf(token)); }
    private String usernameOf(String token) { return sessions.usernameOf(tokenOf(token)); }
}
