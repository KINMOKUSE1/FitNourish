package com.fitnourish.common;

import com.fitnourish.auth.Account;

public final class Access {
    private Access() {}

    public static void requireRole(Account account, String role) {
        if (account == null || !role.equals(account.role)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
    }

    public static void denyAdmin(Account account) {
        if (account != null && Roles.ADMIN.equals(account.role)) {
            throw new ApiException(403, "FORBIDDEN", "管理员无权访问私人指导数据");
        }
    }

    public static void requireSelf(Account account, String ownerId) {
        if (account == null || !account.id.equals(ownerId)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
    }
}
