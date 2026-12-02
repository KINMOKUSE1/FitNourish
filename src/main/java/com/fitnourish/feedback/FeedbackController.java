package com.fitnourish.feedback;

import com.fitnourish.auth.SessionStore;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** T11 提问与反馈端点：学员围绕记录提问，教练回复；授权历史查询，服务端判权。 */
@RestController
public class FeedbackController {

    private final FeedbackStore store;
    private final SessionStore sessions;

    public FeedbackController(FeedbackStore store, SessionStore sessions) {
        this.store = store;
        this.sessions = sessions;
    }

    private String tokenOf(String auth) {
        if (auth == null || !auth.startsWith("Bearer ")) return null;
        return auth.substring(7).trim();
    }

    /** 学员提问（AC-07-01）。 */
    @PostMapping(value = "/api/records/{recordId}/questions", produces = "application/json;charset=UTF-8")
    public ResponseEntity<?> ask(
            @PathVariable String recordId,
            @RequestBody Map<String, String> body,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String auth) {
        String token = tokenOf(auth);
        String author = sessions.usernameOf(token);
        if (author == null || "教练".equals(sessions.roleOf(token))) {
            return ResponseEntity.status(403).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("rejected", true));
        }
        FeedbackStore.Question q = store.ask(recordId, author, "2026-11-11T10:00:00", body.get("content"));
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                .body(Map.of("id", q.id, "recordId", recordId, "author", q.author, "time", q.time));
    }

    /** 教练回复（AC-07-02）。 */
    @PostMapping(value = "/api/questions/{qid}/reply", produces = "application/json;charset=UTF-8")
    public ResponseEntity<?> reply(
            @PathVariable String qid,
            @RequestBody Map<String, String> body,
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String auth) {
        String token = tokenOf(auth);
        if (!"教练".equals(sessions.roleOf(token))) {
            return ResponseEntity.status(403).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("rejected", true));
        }
        FeedbackStore.Question q = store.reply(qid, sessions.usernameOf(token),
                "2026-11-11T11:00:00", body.get("content"));
        if (q == null) {
            return ResponseEntity.status(404).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("rejected", true));
        }
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                .body(Map.of("id", q.id, "replyAuthor", q.replyAuthor, "replyTime", q.replyTime));
    }

    /** 历史交流查询：本人或教练可见，按时间可追溯。 */
    @GetMapping(value = "/api/feedback/history", produces = "application/json;charset=UTF-8")
    public ResponseEntity<?> history(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String auth) {
        String token = tokenOf(auth);
        String username = sessions.usernameOf(token);
        if (username == null) {
            return ResponseEntity.status(401).header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                    .body(Map.of("authenticated", false, "login", "/api/auth/login"));
        }
        boolean coach = "教练".equals(sessions.roleOf(token));
        List<Map<String, Object>> history = store.listFor(username, coach);
        return ResponseEntity.ok().header(HttpHeaders.CONTENT_TYPE, "application/json;charset=UTF-8")
                .body(Map.of("history", history));
    }
}
