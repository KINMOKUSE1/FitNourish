package com.fitnourish.aidraft;

import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * T05 演示级训练草稿存储。
 * 草稿状态仅 draft / published 之外本模块只写 draft（发布属 T06）。
 * 用替身生成，不真实调用 AI（S01/S04 门禁未过）。
 */
@Component
public class DraftStore {

    public static class Draft {
        final String id;
        final String student;
        final String status;
        final String date;
        final String exercise;
        final int sets;
        final int reps;
        final String suggestedWeight;

        Draft(String id, String student, String status, String date, String exercise,
              int sets, int reps, String suggestedWeight) {
            this.id = id;
            this.student = student;
            this.status = status;
            this.date = date;
            this.exercise = exercise;
            this.sets = sets;
            this.reps = reps;
            this.suggestedWeight = suggestedWeight;
        }
    }

    private final Map<String, Draft> drafts = new ConcurrentHashMap<>();
    private int seq = 0;

    public Draft save(String student, String date, String exercise, int sets, int reps, String weight) {
        String id = "D-" + (++seq);
        Draft d = new Draft(id, student, "draft", date, exercise, sets, reps, weight);
        drafts.put(id, d);
        return d;
    }

    public Draft find(String id) {
        return drafts.get(id);
    }

    /** 学员可见性：本模块生成的草稿对学员不可见（学员查询应走 T07 的已发布接口）。 */
    public boolean isVisibleToStudent(String id, String student) {
        // 草稿永不向学员可见
        return false;
    }
}
