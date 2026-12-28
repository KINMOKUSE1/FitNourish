package com.fitnourish.mvp2record;

import com.fitnourish.auth.Account;
import com.fitnourish.common.Access;
import com.fitnourish.common.ApiException;
import com.fitnourish.common.Ids;
import com.fitnourish.common.Roles;
import com.fitnourish.plan.PlanRepository;
import com.fitnourish.plan.PlanService;
import com.fitnourish.plan.TrainingPlan;
import com.fitnourish.record.ExecutionRecord;
import com.fitnourish.record.RecordRepository;
import com.fitnourish.record.RecordService;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 逐组执行、按餐记录与定时扫描幂等（AC-REC-01 / AC-REC-02）。
 * 幂等键（D-04 已确认）：执行记录 student_id + record_date + plan_id；定时扫描 plan_id + scan_date。
 */
@Service
public class Mvp2RecordService {
    private final RecordRepository records;
    private final RecordService recordService;
    private final PlanRepository plans;
    private final PlanDueScanRepository scans;

    public Mvp2RecordService(RecordRepository records, RecordService recordService,
                             PlanRepository plans, PlanDueScanRepository scans) {
        this.records = records;
        this.recordService = recordService;
        this.plans = plans;
        this.scans = scans;
    }

    @Transactional
    public Map<String, Object> submitTraining(Account student, Map<String, Object> body) {
        Access.requireRole(student, Roles.STUDENT);
        if (body.containsKey("requiredSets")) {
            throw new ApiException(400, "VALIDATION", "请求体不得包含 requiredSets，须由服务端按计划汇总（BP-06）");
        }
        LocalDate day = body.get("recordDate") == null ? LocalDate.now() : PlanService.parseDate(body.get("recordDate"));
        String planId = str(body.get("planId"));
        if (planId != null && !planId.isBlank()) {
            ExecutionRecord existing = records.findByStudentIdOrderByCreatedAtDesc(student.id).stream()
                    .filter(r -> RecordService.TRAINING.equals(r.type)
                            && planId.equals(r.planId) && day.equals(r.recordDate))
                    .findFirst().orElse(null);
            if (existing != null) {
                Map<String, Object> view = RecordService.view(existing);
                view.put("idempotentReplay", true);
                return view;
            }
        }
        Map<String, Object> created = recordService.submitTraining(student, body);
        created.put("idempotentReplay", false);
        return created;
    }

    @Transactional
    public Map<String, Object> submitMeal(Account student, Map<String, Object> body) {
        Access.requireRole(student, Roles.STUDENT);
        LocalDate day = body.get("recordDate") == null ? LocalDate.now() : PlanService.parseDate(body.get("recordDate"));
        String adviceId = str(body.get("adviceId"));
        String mealTime = str(body.get("mealTime"));
        if (adviceId != null && mealTime != null) {
            ExecutionRecord existing = records.findByStudentIdOrderByCreatedAtDesc(student.id).stream()
                    .filter(r -> RecordService.MEAL.equals(r.type)
                            && adviceId.equals(r.adviceId) && mealTime.equals(r.mealTime)
                            && day.equals(r.recordDate))
                    .findFirst().orElse(null);
            if (existing != null) {
                Map<String, Object> view = RecordService.view(existing);
                view.put("idempotentReplay", true);
                return view;
            }
        }
        Map<String, Object> created = recordService.submitMeal(student, body);
        created.put("idempotentReplay", false);
        return created;
    }

    @Transactional
    public Map<String, Object> scanDuePlans(Account admin, LocalDate scanDate) {
        Access.requireRole(admin, Roles.ADMIN);
        LocalDate day = scanDate == null ? LocalDate.now() : scanDate;
        int scanned = 0;
        int skipped = 0;
        List<Map<String, Object>> results = new ArrayList<>();
        for (TrainingPlan plan : plans.findAll()) {
            if (!PlanService.PUBLISHED.equals(plan.status) || !day.equals(plan.trainingDate)) {
                continue;
            }
            if (scans.findByPlanIdAndScanDate(plan.id, day).isPresent()) {
                skipped++;
                results.add(Map.of("planId", plan.id, "result", "SKIPPED"));
                continue;
            }
            try {
                PlanDueScan entry = new PlanDueScan();
                entry.id = Ids.next("SCAN");
                entry.planId = plan.id;
                entry.scanDate = day;
                scans.saveAndFlush(entry);
                scanned++;
                results.add(Map.of("planId", plan.id, "result", "SCANNED"));
            } catch (DataIntegrityViolationException ex) {
                skipped++;
                results.add(Map.of("planId", plan.id, "result", "SKIPPED"));
            }
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("scanDate", day);
        body.put("scanned", scanned);
        body.put("skipped", skipped);
        body.put("results", results);
        return body;
    }

    public Map<String, Object> listScans(Account admin) {
        Access.requireRole(admin, Roles.ADMIN);
        List<Map<String, Object>> list = scans.findAll().stream().map(s -> {
            Map<String, Object> view = new LinkedHashMap<>();
            view.put("id", s.id);
            view.put("planId", s.planId);
            view.put("scanDate", s.scanDate);
            view.put("status", s.status);
            view.put("createdAt", s.createdAt);
            return view;
        }).toList();
        return Map.of("scans", list);
    }

    private static String str(Object value) { return value == null ? null : String.valueOf(value); }
}
