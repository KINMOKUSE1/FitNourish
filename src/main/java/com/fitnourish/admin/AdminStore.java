package com.fitnourish.admin;

import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * T02 演示级账号与公共动作存储。
 * 内存中保存，重启丢失；仅用于 AC-09-01 / AC-09-04 的最小验证。
 */
@Component
public class AdminStore {

    public static class Account {
        final String username;
        final String role;
        final boolean enabled;

        Account(String username, String role, boolean enabled) {
            this.username = username;
            this.role = role;
            this.enabled = enabled;
        }
    }

    public static class Exercise {
        final String name;
        final boolean enabled;

        Exercise(String name, boolean enabled) {
            this.name = name;
            this.enabled = enabled;
        }
    }

    private final Map<String, Account> accounts = new ConcurrentHashMap<>();
    private final Map<String, Exercise> exercises = new ConcurrentHashMap<>();

    public boolean saveAccount(String username, String role) {
        if (username == null || username.isBlank() || !isAllowedRole(role)) {
            return false;
        }
        if (accounts.containsKey(username)) {
            return false;
        }
        accounts.put(username, new Account(username, role, true));
        return true;
    }

    public Account findAccount(String username) {
        return accounts.get(username);
    }

    /** 新增公共动作：空名或重名均拒绝（AC-09-07）。 */
    public String addExercise(String name) {
        if (name == null || name.isBlank()) {
            return "名称不能为空";
        }
        if (exercises.containsKey(name)) {
            return "名称已存在";
        }
        exercises.put(name, new Exercise(name, true));
        return null;
    }

    public boolean hasExercise(String name) {
        return exercises.containsKey(name);
    }

    public Map<String, Exercise> allExercises() {
        return Map.copyOf(exercises);
    }

    private boolean isAllowedRole(String role) {
        return "学员".equals(role) || "教练".equals(role) || "管理员".equals(role);
    }
}
