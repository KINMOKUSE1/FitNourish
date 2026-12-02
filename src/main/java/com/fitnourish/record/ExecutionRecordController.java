package com.fitnourish.record;

import com.fitnourish.auth.SessionStore;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** T10 执行记录端点：学员提交训练/餐食记录，授权查询；服务端判权。 */
@RestController
public class ExecutionRecordController {

    private final ExecutionRecordStore store;
    private final SessionStore sessions;

    public ExecutionRecordController(ExecutionRecordStore store, SessionStore sessions) {
        this.store = store;
        this.sessions = sessions;
    }

    private String tokenOf(String auth) {
        if (auth == null || !auth.startsWith("Bearer ")) return null;
        return auth.substring(7).trim();
    }

    /** 提交训练完成情况（AC-06-01）。 */
    @PostMapping(value = "/api/records/training", produces = "application/json;charset=UTF-8")
    public ResponseEntity<?> submitTraining(
            @RequestBody Map<String, Object> body,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String auth) {
        String token = tokenOf(auth);
        String owner = sessions.usernameOf(token);
        if (owner == null) {
            return ResponseEntity.status(401).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("authenticated", false));
        }
        ExecutionRecordStore.Rec r = store.addTraining(owner,
                String.valueOf(body.get("planId")),
                Integer.parseInt(String.valueOf(body.get("requiredSets"))),
                Integer.parseInt(String.valueOf(body.get("completedSets"))),
                String.valueOf(body.get("feeling")));
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                .body(Map.of("id", r.id, "type", "training", "requiredSets", r.data.get("requiredSets"),
                        "completedSets", r.data.get("completedSets")));
    }

    /** 提交餐食文字记录（AC-06-02）：只有餐次与文字，无照片/热量。 */
    @PostMapping(value = "/api/records/meal", produces = "application/json;charset=UTF-8")
    public ResponseEntity<?> submitMeal(
            @RequestBody Map<String, String> body,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String auth) {
        String token = tokenOf(auth);
        String owner = sessions.usernameOf(token);
        if (owner == null) {
            return ResponseEntity.status(401).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("authenticated", false));
        }
        ExecutionRecordStore.Rec r = store.addMeal(owner,
                body.get("adviceId"), body.get("mealTime"), body.get("text"));
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                .body(Map.of("id", r.id, "mealTime", r.data.get("mealTime"), "text", r.data.get("text")));
    }

    /** 授权查询：学员查本人、教练查负责学员（演示按教练放开）。 */
    @GetMapping(value = "/api/records/execution", produces = "application/json;charset=UTF-8")
    public ResponseEntity<?> list(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String auth) {
        String token = tokenOf(auth);
        String username = sessions.usernameOf(token);
        if (username == null) {
            return ResponseEntity.status(401).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("authenticated", false, "login", "/api/auth/login"));
        }
        boolean coach = "教练".equals(sessions.roleOf(token));
        List<Map<String, Object>> records = store.listFor(username, coach);
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                .body(Map.of("records", records));
    }
}
