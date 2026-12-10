package com.fitnourish.auth;

import com.fitnourish.common.ApiException;
import com.fitnourish.common.Access;
import com.fitnourish.common.Roles;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.Map;

@Service
public class AuthService {
    private final AccountRepository accounts;
    private final SessionStore sessions;
    private final PasswordEncoder passwordEncoder;

    public AuthService(AccountRepository accounts, SessionStore sessions, PasswordEncoder passwordEncoder) {
        this.accounts = accounts;
        this.sessions = sessions;
        this.passwordEncoder = passwordEncoder;
    }

    public Map<String, Object> login(String username, String password) {
        if (username == null || username.isBlank() || password == null || password.isBlank()) {
            throw new ApiException(400, "VALIDATION", "用户名和密码不能为空");
        }
        Account account = accounts.findByUsername(username.trim()).orElse(null);
        if (account == null || !passwordEncoder.matches(password, account.passwordHash)) {
            throw new ApiException(401, "AUTH_INVALID", "账号或密码错误");
        }
        if (!account.enabled) {
            throw new ApiException(401, "ACCOUNT_DISABLED", "账号不可用");
        }
        String token = sessions.create(account.id);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("token", token);
        body.put("accountId", account.id);
        body.put("username", account.username);
        body.put("role", account.role);
        body.put("displayName", account.displayName);
        return body;
    }

    public Account require(String authorization) {
        String token = tokenOf(authorization);
        String accountId = sessions.accountIdOf(token);
        if (accountId == null) {
            throw new ApiException(401, "AUTH_REQUIRED", "请先登录");
        }
        Account account = accounts.findById(accountId).orElse(null);
        if (account == null) {
            sessions.invalidate(token);
            throw new ApiException(401, "AUTH_REQUIRED", "会话已失效");
        }
        if (!account.enabled) {
            sessions.invalidate(token);
            throw new ApiException(401, "AUTH_REQUIRED", "会话已失效");
        }
        return account;
    }

    public Account requireRole(String authorization, String role) {
        Account account = require(authorization);
        Access.requireRole(account, role);
        return account;
    }

    public void logout(String authorization) {
        String token = tokenOf(authorization);
        if (token != null) {
            sessions.invalidate(token);
        }
    }

    public static String tokenOf(String authorization) {
        if (authorization == null || authorization.isBlank()) {
            return null;
        }
        String value = authorization.trim();
        return value.startsWith("Bearer ") ? value.substring(7) : value;
    }

    public Map<String, Object> me(Account account) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("accountId", account.id);
        body.put("username", account.username);
        body.put("role", account.role);
        body.put("displayName", account.displayName);
        body.put("enabled", account.enabled);
        return body;
    }

    public static void requireAccountEnabled(Account account) {
        if (account == null || !account.enabled) {
            throw new ApiException(401, "AUTH_REQUIRED", "会话已失效");
        }
    }

    public static boolean isRole(Account account, String role) {
        return account != null && role.equals(account.role);
    }

    public static String roleName(Account account) {
        return account == null ? null : account.role;
    }

    public static String requireStudent(Account account) {
        Access.requireRole(account, Roles.STUDENT);
        return account.id;
    }

    public static String requireCoach(Account account) {
        Access.requireRole(account, Roles.COACH);
        return account.id;
    }
}
