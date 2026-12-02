package com.fitnourish.planquery;

import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * T07 已发布训练版本查询的样例存储（演示级，内存）。
 *
 * <p>只保存"已发布"快照；草稿 D-001 刻意不放入本存储，
 * 从结构上保证学员查询接口无法返回草稿字段。对应 AC-03-05。</p>
 */
@Component
public class PublishedPlanStore {

    /** 发布快照：仅要让学员看到的已发布计划。 */
    private final Map<String, Map<String, Object>> published = new LinkedHashMap<>();

    public PublishedPlanStore() {
        // P-001：T-001 的已发布训练计划（ACT-001 / 3 组 / 10 次）
        Map<String, Object> p001 = new LinkedHashMap<>();
        p001.put("id", "P-001");
        p001.put("owner", "T-001");
        p001.put("status", "published");
        p001.put("exercise", "ACT-001");
        p001.put("sets", 3);
        p001.put("reps", 10);
        published.put("P-001", p001);

        // 另一学员的已发布计划，用于验证学员只见本人
        Map<String, Object> p002 = new LinkedHashMap<>();
        p002.put("id", "P-002");
        p002.put("owner", "T-002");
        p002.put("status", "published");
        p002.put("exercise", "ACT-002");
        p002.put("sets", 4);
        p002.put("reps", 8);
        published.put("P-002", p002);
    }

    /** 按学员列出其已发布计划；不含任何草稿。 */
    public List<Map<String, Object>> listFor(String username) {
        List<Map<String, Object>> result = new ArrayList<>();
        for (Map<String, Object> p : published.values()) {
            if (username.equals(p.get("owner"))) {
                result.add(new LinkedHashMap<>(p));
            }
        }
        return result;
    }

    /** 按 id 查已发布计划；草稿 id（如 D-001）返回 null。 */
    public Map<String, Object> findPublished(String id) {
        Map<String, Object> p = published.get(id);
        return p == null ? null : new LinkedHashMap<>(p);
    }
}
