package com.fitnourish.relationship;

import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;

/**
 * T04 演示级指导关系存储。
 *
 * 关系门禁（见 plans/mvp1-plan.md）：谁能建立/结束关系、多教练规则均未定。
 * 故本实现只预置"生效/已结束"样例数据用于读取契约验证，
 * 不实现真实建立/结束流程，不声称 AC-02-05/06 端到端通过。
 */
@Component
public class RelationshipStore {

    public static class Relation {
        final String coach;
        final String student;
        final String status;   // 生效 / 已结束
        final String createdAt;

        Relation(String coach, String student, String status, String createdAt) {
            this.coach = coach;
            this.student = student;
            this.status = status;
            this.createdAt = createdAt;
        }
    }

    private final List<Relation> relations = new CopyOnWriteArrayList<>();

    public RelationshipStore() {
        // 样例：C-001 负责 T-001（生效）；C-002 与 T-002 已结束
        relations.add(new Relation("C-001", "T-001", "生效", "2026-11-01T09:00:00"));
        relations.add(new Relation("C-002", "T-002", "已结束", "2026-10-15T10:00:00"));
    }

    /** 教练的生效负责学员列表 */
    public List<String> activeStudentsOf(String coach) {
        return relations.stream()
                .filter(r -> r.coach.equals(coach) && "生效".equals(r.status))
                .map(r -> r.student)
                .toList();
    }

    /** 学员的生效负责教练列表 */
    public List<String> activeCoachesOf(String student) {
        return relations.stream()
                .filter(r -> r.student.equals(student) && "生效".equals(r.status))
                .map(r -> r.coach)
                .toList();
    }

    /** 查询关系（含状态与时间），供授权查询契约用 */
    public Relation find(String coach, String student) {
        return relations.stream()
                .filter(r -> r.coach.equals(coach) && r.student.equals(student))
                .findFirst().orElse(null);
    }

    public boolean isActive(String coach, String student) {
        Relation r = find(coach, student);
        return r != null && "生效".equals(r.status);
    }
}
