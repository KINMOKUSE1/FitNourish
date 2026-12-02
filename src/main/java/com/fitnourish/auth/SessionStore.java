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

    // S8 整改：移除了预置的学员会话夹具。会话只能由 login 签发，
    // 测试必须用真实 token 访问，避免"登录失效时测试仍然通过"。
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

    /** T06 起需要：返回会话所属账号；会话无效返回 null。 */
    public String usernameOf(String token) {
        if (token == null) {
            return null;
        }
        Session s = sessions.get(token);
        return s == null ? null : s.username;
    }
}
