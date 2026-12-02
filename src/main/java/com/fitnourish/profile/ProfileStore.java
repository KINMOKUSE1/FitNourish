package com.fitnourish.profile;

import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * T03 演示级档案存储 + 最小指导关系样例。
 * 关系按样例预置（C-001↔T-001 生效），真实验收待 T04 与关系门禁确认。
 */
@Component
public class ProfileStore {

    public static class Profile {
        final String goal;
        final String experience;
        final int sessionsPerWeek;
        final String equipment;

        Profile(String goal, String experience, int sessionsPerWeek, String equipment) {
            this.goal = goal;
            this.experience = experience;
            this.sessionsPerWeek = sessionsPerWeek;
            this.equipment = equipment;
        }
    }

    private final Map<String, Profile> profiles = new ConcurrentHashMap<>();
    // 样例关系：负责教练 → 学员集合（真实规则待 T04 确认）
    private final Map<String, Set<String>> coachToStudents = new ConcurrentHashMap<>();

    public ProfileStore() {
        coachToStudents.put("C-001", Set.of("T-001"));
    }

    public void save(String username, Profile profile) {
        profiles.put(username, profile);
    }

    public Profile find(String username) {
        return profiles.get(username);
    }

    public boolean isResponsibleCoach(String coach, String student) {
        return coachToStudents.getOrDefault(coach, Set.of()).contains(student);
    }
}
