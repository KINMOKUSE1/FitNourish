package com.fitnourish.admin;

import com.fitnourish.auth.Account;
import com.fitnourish.auth.AccountRepository;
import com.fitnourish.auth.SessionStore;
import com.fitnourish.common.Access;
import com.fitnourish.common.ApiException;
import com.fitnourish.common.Ids;
import com.fitnourish.common.Roles;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class AdminService {
    private final AccountRepository accounts;
    private final ExerciseRepository exercises;
    private final SessionStore sessions;
    private final PasswordEncoder passwordEncoder;

    public AdminService(AccountRepository accounts, ExerciseRepository exercises,
                        SessionStore sessions, PasswordEncoder passwordEncoder) {
        this.accounts = accounts;
        this.exercises = exercises;
        this.sessions = sessions;
        this.passwordEncoder = passwordEncoder;
    }

    @Transactional
    public Map<String, Object> createAccount(Account admin, String username, String password,
                                             String role, String displayName) {
        Access.requireRole(admin, Roles.ADMIN);
        if (username == null || username.isBlank()) {
            throw new ApiException(400, "VALIDATION", "用户名不能为空");
        }
        if (password == null || password.isBlank()) {
            throw new ApiException(400, "VALIDATION", "密码不能为空");
        }
        if (!Roles.valid(role)) {
            throw new ApiException(422, "VALIDATION", "角色只能是学员、教练或管理员");
        }
        String name = username.trim();
        if (accounts.existsByUsername(name)) {
            throw new ApiException(409, "CONFLICT", "用户名已存在");
        }
        Account account = new Account();
        account.id = Ids.next("U");
        account.username = name;
        account.passwordHash = passwordEncoder.encode(password);
        account.role = role;
        account.displayName = displayName == null || displayName.isBlank() ? name : displayName.trim();
        account.enabled = true;
        account.createdAt = LocalDateTime.now();
        accounts.save(account);
        return accountView(account);
    }

    public Map<String, Object> listAccounts(Account admin) {
        Access.requireRole(admin, Roles.ADMIN);
        return Map.of("accounts", accounts.findAll().stream().map(AdminService::accountView).toList());
    }

    @Transactional
    public Map<String, Object> changeRole(Account admin, String id, String role) {
        Access.requireRole(admin, Roles.ADMIN);
        if (!Roles.valid(role)) {
            throw new ApiException(422, "VALIDATION", "角色只能是学员、教练或管理员");
        }
        Account account = requireAccount(id);
        account.role = role;
        accounts.save(account);
        return accountView(account);
    }

    @Transactional
    public Map<String, Object> setStatus(Account admin, String id, Boolean enabled) {
        Access.requireRole(admin, Roles.ADMIN);
        if (enabled == null) {
            throw new ApiException(400, "VALIDATION", "enabled 不能为空");
        }
        Account account = requireAccount(id);
        account.enabled = enabled;
        accounts.save(account);
        if (!enabled) {
            sessions.invalidateByAccount(account.id);
        }
        return accountView(account);
    }

    @Transactional
    public Map<String, Object> addExercise(Account admin, String name) {
        Access.requireRole(admin, Roles.ADMIN);
        if (name == null || name.isBlank()) {
            throw new ApiException(400, "VALIDATION", "名称不能为空");
        }
        String trimmed = name.trim();
        if (exercises.existsByName(trimmed)) {
            throw new ApiException(400, "VALIDATION", "名称已存在");
        }
        Exercise exercise = new Exercise();
        exercise.id = Ids.next("ACT");
        exercise.name = trimmed;
        exercise.enabled = true;
        exercise.createdAt = LocalDateTime.now();
        exercises.save(exercise);
        return exerciseView(exercise);
    }

    @Transactional
    public Map<String, Object> setExerciseStatus(Account admin, String id, Boolean enabled) {
        Access.requireRole(admin, Roles.ADMIN);
        if (enabled == null) {
            throw new ApiException(400, "VALIDATION", "enabled 不能为空");
        }
        Exercise exercise = exercises.findById(id)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "动作不存在"));
        exercise.enabled = enabled;
        exercises.save(exercise);
        return exerciseView(exercise);
    }

    public List<Map<String, Object>> catalog(Account account) {
        if (account == null) {
            throw new ApiException(401, "AUTH_REQUIRED", "请先登录");
        }
        return exercises.findAllByOrderByCreatedAtAsc().stream().map(AdminService::exerciseView).toList();
    }

    private Account requireAccount(String id) {
        return accounts.findById(id).orElseThrow(() -> new ApiException(404, "NOT_FOUND", "账号不存在"));
    }

    public static Map<String, Object> accountView(Account account) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", account.id);
        body.put("username", account.username);
        body.put("role", account.role);
        body.put("displayName", account.displayName);
        body.put("enabled", account.enabled);
        body.put("createdAt", account.createdAt);
        return body;
    }

    public static Map<String, Object> exerciseView(Exercise exercise) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", exercise.id);
        body.put("name", exercise.name);
        body.put("enabled", exercise.enabled);
        body.put("createdAt", exercise.createdAt);
        return body;
    }
}
