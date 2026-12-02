package com.fitnourish.record;

import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** T10 执行记录存储（演示级，内存）。训练记录固定关联发布版本 P-001 及其当时动作组次。 */
@Component
public class ExecutionRecordStore {

    public static class Rec {
        public String id;
        public String owner;
        public String type;
        public Map<String, Object> data;

        Rec(String id, String owner, String type, Map<String, Object> data) {
            this.id = id; this.owner = owner; this.type = type; this.data = data;
        }
    }

    private final List<Rec> records = new ArrayList<>();

    /** 训练执行记录：结构化字段 requiredSets/completedSets + 当时动作组次快照。 */
    public Rec addTraining(String owner, String planId, int requiredSets, int completedSets, String feeling) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("planId", planId);
        data.put("exercise", "ACT-001");           // P-001 当时的动作
        data.put("setsAtPublish", requiredSets);   // P-001 当时的组数快照
        data.put("repsAtPublish", 10);             // P-001 当时的次数快照
        data.put("requiredSets", requiredSets);    // 供 M08 完成率
        data.put("completedSets", completedSets);  // 供 M08 完成率
        data.put("feeling", feeling);
        Rec r = new Rec("R-" + String.format("%03d", records.size() + 1), owner, "training", data);
        records.add(r);
        return r;
    }

    /** 餐食文字记录：只有餐次与文字，无照片/热量字段。 */
    public Rec addMeal(String owner, String adviceId, String mealTime, String text) {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("adviceId", adviceId);
        data.put("mealTime", mealTime);
        data.put("text", text);
        Rec r = new Rec("R-" + String.format("%03d", records.size() + 1), owner, "meal", data);
        records.add(r);
        return r;
    }

    /** 授权查询：本人可见；教练由控制器判断是否负责（本演示按 owner 或管理员放开）。 */
    public List<Map<String, Object>> listFor(String username, boolean coach) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Rec r : records) {
            if (coach || r.owner.equals(username)) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", r.id); m.put("type", r.type); m.put("owner", r.owner);
                m.putAll(r.data);
                out.add(m);
            }
        }
        return out;
    }
}
