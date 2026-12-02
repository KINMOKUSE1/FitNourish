package com.fitnourish.progress;

import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** T12 进度聚合的只读样例数据（演示级，内存）。新周期不改旧值。 */
@Component
public class ProgressStore {

    /** 训练完成率来源：P-001 要求 3 组、R-001 完成 2 组。 */
    public Map<String, Object> completion(String planId) {
        Map<String, Object> m = new LinkedHashMap<>();
        if ("P-001".equals(planId)) {
            m.put("planId", planId);
            m.put("requiredSets", 3);
            m.put("completedSets", 2);
            m.put("rate", 67); // 2 ÷ 3 × 100% 取整数
        }
        return m;
    }

    /** 体重记录：按日期先后取首末两条。 */
    private record Weight(String date, double kg) {}

    private final List<Weight> weights = new ArrayList<>();
    public ProgressStore() {
        weights.add(new Weight("2026-11-03", 61.5));
        weights.add(new Weight("2026-11-10", 62.5));
    }

    public Map<String, Object> weightChange() {
        List<Weight> sorted = new ArrayList<>(weights);
        sorted.sort(Comparator.comparing(Weight::date));
        Weight first = sorted.get(0);
        Weight last = sorted.get(sorted.size() - 1);
        double delta = last.kg - first.kg;
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("start", first.kg);
        m.put("end", last.kg);
        m.put("startDate", first.date);
        m.put("endDate", last.date);
        m.put("change", Math.round(delta * 10.0) / 10.0); // +1.0
        return m;
    }

    /** 历史按计划版本组织（样例），每条含当时内容与对应记录/反馈。新周期 P-002 不改 P-001。 */
    public List<Map<String, Object>> history() {
        List<Map<String, Object>> out = new ArrayList<>();
        Map<String, Object> p1 = new LinkedHashMap<>();
        p1.put("planId", "P-001");
        p1.put("exercise", "ACT-001");
        p1.put("sets", 3);
        p1.put("reps", 10);
        p1.put("record", "R-001");
        p1.put("feedback", "本周不补练，下周期降低组数");
        p1.put("period", "2026-11-03");
        out.add(p1);
        // P-002 为新周期，独立条目，不改 P-001 的组次
        Map<String, Object> p2 = new LinkedHashMap<>();
        p2.put("planId", "P-002");
        p2.put("exercise", "ACT-001");
        p2.put("sets", 4);
        p2.put("reps", 8);
        p2.put("period", "2026-11-10");
        out.add(p2);
        return out;
    }
}
