package com.fitnourish.auth;

import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * 会话只保存 token -> accountId。角色与启停每次请求实时查库，
 * 因此角色变更即时生效、停用账号时旧 token 立即失效。
 */
@Component
public class SessionStore {

    private final Map<String, String> sessions = new ConcurrentHashMap<>();

    public String create(String accountId) {
        String token = UUID.randomUUID().toString();
        sessions.put(token, accountId);
        return token;
    }

    public boolean invalidate(String token) {
        return token != null && sessions.remove(token) != null;
    }

    public String accountIdOf(String token) {
        return token == null ? null : sessions.get(token);
    }

    public void invalidateByAccount(String accountId) {
        if (accountId == null) {
            return;
        }
        sessions.entrySet().removeIf(e -> accountId.equals(e.getValue()));
    }
}
