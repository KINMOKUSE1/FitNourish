package com.fitnourish.auth;

import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * T01 演示级控制器：仅实现 AC-01-01 / AC-01-02 需要的最小端点。
 * 权限判定在服务端进行（SessionStore），不依赖前端隐藏。
 */
@RestController
public class AuthController {

    private final SessionStore sessions;

    public AuthController(SessionStore sessions) {
        this.sessions = sessions;
    }

    /** AC-01-01: 正确凭据建立学员会话 */
    @PostMapping("/api/auth/login")
    public ResponseEntity<Map<String, Object>> login(@RequestBody Map<String, String> body) {
        String username = body.get("username");
        String password = body.get("password");

        // 演示夹具：T-001 + correct-password 为有效凭据（虚构数据，见 Spec 第 8 节）
        if ("T-001".equals(username) && "correct-password".equals(password)) {
            String token = sessions.create(username, "学员");
            return ResponseEntity.ok()
                    .header(HttpHeaders.AUTHORIZATION, token)
                    .body(Map.of(
                            "authenticated", true,
                            "role", "学员",
                            "username", username
                    ));
        }

        // AC-01-03：错误凭据不区分账号不存在与密码错误
        return ResponseEntity.status(401).body(Map.of(
                "authenticated", false,
                "message", "账号或密码错误"
        ));
    }

    /** AC-01-02: 退出使会话失效 */
    @PostMapping("/api/auth/logout")
    public ResponseEntity<Void> logout(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token) {
        sessions.invalidate(stripBearer(token));
        return ResponseEntity.ok().build();
    }

    /** AC-01-01: 学员只见学员入口 */
    @GetMapping(value = "/api/menu", produces = "application/json;charset=UTF-8")
    public ResponseEntity<Map<String, Object>> menu(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token) {
        String role = sessions.roleOf(stripBearer(token));
        if (!"学员".equals(role)) {
            return ResponseEntity.status(401).body(Map.of("message", "请先登录"));
        }
        return ResponseEntity.ok().body(Map.of(
                "role", "学员",
                "entries", List.of("我的档案", "已发布训练计划", "执行记录", "反馈与进度")
        ));
    }

    /** AC-01-02: 退出后绕过界面直访执行记录列表，服务端拒绝 */
    @GetMapping("/api/records/execution")
    public ResponseEntity<Map<String, Object>> executionRecords(
            @RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String token) {
        String role = sessions.roleOf(stripBearer(token));
        if (role == null) {
            // 未认证：返回 401，无记录数据，引导登录（login 字段对应 Spec "引导至登录"）
            return ResponseEntity.status(401).body(Map.of(
                    "authenticated", false,
                    "message", "请先登录",
                    "login", "/api/auth/login"
            ));
        }
        // 演示夹具：空列表（有会话时可执行记录为空）
        return ResponseEntity.ok().body(Map.of("records", List.of()));
    }

    private String stripBearer(String header) {
        if (header == null) {
            return null;
        }
        return header.startsWith("Bearer ") ? header.substring(7) : header;
    }
}
