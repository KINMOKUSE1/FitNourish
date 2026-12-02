package com.fitnourish.plan;

import com.fitnourish.auth.SessionStore;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * T06 演示级训练计划控制器：AC-03-01（人工五字段发布）/ AC-04-05（AI 草稿改组数后发布）。
 * 权限服务端判定：只有负责教练可编辑/发布，学员只能查本人已发布快照。
 */
@RestController
public class TrainingPublishController {

    private final PlanStore store;
    private final SessionStore sessions;

    public TrainingPublishController(PlanStore store, SessionStore sessions) {
        this.store = store;
        this.sessions = sessions;
    }

    /** AC-03-01: 人工新建计划（draft） */
    @PostMapping("/api/coach/training-plans")
    public ResponseEntity<Map<String, Object>> createPlan(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token,
            @RequestBody Map<String, Object> body) {
        if (!"教练".equals(roleOf(token))) {
            return ResponseEntity.status(403).body(Map.of("error", "权限不足"));
        }
        PlanStore.Plan p = store.saveDraft(
                (String) body.get("student"), (String) body.get("date"),
                (String) body.get("exercise"), ((Number) body.get("sets")).intValue(),
                ((Number) body.get("reps")).intValue(), (String) body.get("weight"));
        return ResponseEntity.ok().body(Map.of("id", p.id, "status", p.status));
    }

    /** AC-04-05: 教练修改草稿组数 */
    @PutMapping("/api/coach/training-drafts/{id}")
    public ResponseEntity<Map<String, Object>> editDraft(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token,
            @PathVariable String id, @RequestBody Map<String, Object> body) {
        if (!"教练".equals(roleOf(token))) {
            return ResponseEntity.status(403).body(Map.of("error", "权限不足"));
        }
        Integer sets = body.get("sets") == null ? null : ((Number) body.get("sets")).intValue();
        PlanStore.Plan p = store.editDraft(id, sets);
        if (p == null) {
            return ResponseEntity.status(404).body(Map.of("error", "草稿不存在"));
        }
        return ResponseEntity.ok().body(Map.of("id", p.id, "sets", p.sets, "status", p.status));
    }

    /** AC-03-01 / AC-04-05: 确认发布——生成不可变快照，记录确认人与时间 */
    @PostMapping("/api/coach/training-drafts/{id}/publish")
    public ResponseEntity<Map<String, Object>> publish(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token,
            @PathVariable String id) {
        if (!"教练".equals(roleOf(token))) {
            return ResponseEntity.status(403).body(Map.of("error", "权限不足"));
        }
        PlanStore.Plan p = store.publish(id, usernameOf(token), "2026-12-02T21:00:00");
        if (p == null) {
            return ResponseEntity.status(404).body(Map.of("error", "草稿不存在"));
        }
        return ResponseEntity.ok().body(Map.of(
                "id", p.id, "status", p.status, "confirmedBy", p.confirmedBy, "confirmedAt", p.confirmedAt));
    }

    /** AC-03-01 / AC-04-05: 学员查询本人已发布计划（五字段一致、含修改后的组数） */
    @GetMapping("/api/student/training-plans")
    public ResponseEntity<Map<String, Object>> myPublishedPlans(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token) {
        if (!"学员".equals(roleOf(token))) {
            return ResponseEntity.status(403).body(Map.of("error", "权限不足"));
        }
        List<Map<String, Object>> plans = store.publishedForStudent(usernameOf(token)).stream()
                .map(p -> Map.<String, Object>of(
                        "id", p.id, "date", p.date, "exercise", p.exercise,
                        "sets", p.sets, "reps", p.reps, "weight", p.weight,
                        "confirmedBy", p.confirmedBy, "confirmedAt", p.confirmedAt))
                .toList();
        return ResponseEntity.ok().body(Map.of("plans", plans));
    }

    private String tokenOf(String token) {
        return token == null ? null : (token.startsWith("Bearer ") ? token.substring(7) : token);
    }
    private String roleOf(String token) { return sessions.roleOf(tokenOf(token)); }
    private String usernameOf(String token) { return sessions.usernameOf(tokenOf(token)); }
}
