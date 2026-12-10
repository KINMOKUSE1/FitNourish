package com.fitnourish.common;

public final class Roles {
    public static final String STUDENT = "学员";
    public static final String COACH = "教练";
    public static final String ADMIN = "管理员";

    private Roles() {}

    public static boolean valid(String role) {
        return STUDENT.equals(role) || COACH.equals(role) || ADMIN.equals(role);
    }
}
