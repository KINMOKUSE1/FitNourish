package com.fitnourish.plan;

import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * T06 演示级计划存储：草稿与发布快照分离。
 * 发布生成不可变快照，不覆盖历史版本（ADR 002 方向）。
 * S03 版本探针未执行，不声称并发双写/回滚验收通过。
 */
@Component
public class PlanStore {

    public static class Plan {
        final String id;
        final String student;
        final String status;      // draft / published
        final String date;
        final String exercise;
        final int sets;
        final int reps;
        final String weight;
        final String confirmedBy;
        final String confirmedAt;

        Plan(String id, String student, String status, String date, String exercise,
             int sets, int reps, String weight, String confirmedBy, String confirmedAt) {
            this.id = id;
            this.student = student;
            this.status = status;
            this.date = date;
            this.exercise = exercise;
            this.sets = sets;
            this.reps = reps;
            this.weight = weight;
            this.confirmedBy = confirmedBy;
            this.confirmedAt = confirmedAt;
        }
    }

    private final Map<String, Plan> drafts = new ConcurrentHashMap<>();
    private final List<Plan> published = new ArrayList<>();
    private int seq = 0;

    /** 新建/更新草稿 */
    public Plan saveDraft(String student, String date, String exercise, int sets, int reps, String weight) {
        String id = "D-" + (++seq);
        Plan p = new Plan(id, student, "draft", date, exercise, sets, reps, weight, null, null);
        drafts.put(id, p);
        return p;
    }

    public Plan findDraft(String id) {
        return drafts.get(id);
    }

    /** 编辑草稿字段（如改组数），返回新的草稿对象 */
    public Plan editDraft(String id, Integer sets) {
        Plan old = drafts.get(id);
        if (old == null || !"draft".equals(old.status)) {
            return null;
        }
        Plan p = new Plan(old.id, old.student, "draft", old.date, old.exercise,
                sets == null ? old.sets : sets, old.reps, old.weight, null, null);
        drafts.put(id, p);
        return p;
    }

    /** 发布：从草稿生成不可变发布快照，记录确认人与时间；草稿转 published */
    public Plan publish(String id, String confirmedBy, String confirmedAt) {
        Plan d = drafts.get(id);
        if (d == null || !"draft".equals(d.status)) {
            return null;
        }
        Plan pub = new Plan(d.id, d.student, "published", d.date, d.exercise,
                d.sets, d.reps, d.weight, confirmedBy, confirmedAt);
        published.add(pub);          // 快照独立保存，不覆盖历史
        drafts.remove(id);
        return pub;
    }

    /** 学员查询本人已发布计划（只返回 published 快照） */
    public List<Plan> publishedForStudent(String student) {
        return published.stream().filter(p -> p.student.equals(student)).toList();
    }
}
