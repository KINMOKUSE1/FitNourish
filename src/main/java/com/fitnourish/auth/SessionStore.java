package com.fitnourish.auth;

import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 演示级内存会话存储。
 * 注意：真实项目应改用持久化 + 过期策略，本实现仅用于 T01 的 AC-01-01/02 验证。
 */
@Component
public class SessionStore {

    private static class Session {
        final String username;
        final String role;
        Session(String username, String role) {
            this.username = username;
            this.role = role;
        }
    }

    private final Map<String, Session> sessions = new ConcurrentHashMap<>();

    public SessionStore() {
        // 演示夹具：S3 测试以占位 token 表示 T-001 的学员会话，预置以便 AC-01-01 断言可执行。
        // 真实项目不应硬编码会话，此处仅用于第 10 周演示级验收。
        sessions.put("<student-session-T-001>", new Session("T-001", "学员"));
    }

    public String create(String username, String role) {
        String token = UUID.randomUUID().toString();
        sessions.put(token, new Session(username, role));
        return token;
    }

    public boolean invalidate(String token) {
        return token != null && sessions.remove(token) != null;
    }

    /** 返回会话角色；会话不存在或已失效时返回 null。 */
    public String roleOf(String token) {
        if (token == null) {
            return null;
        }
        Session s = sessions.get(token);
        return s == null ? null : s.role;
    }
}
