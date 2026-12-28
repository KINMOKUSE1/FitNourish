package com.fitnourish.mvp2record;

import com.fitnourish.auth.AuthService;
import com.fitnourish.plan.PlanService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.Map;

@RestController
public class Mvp2RecordController {
    private final AuthService auth;
    private final Mvp2RecordService records;

    public Mvp2RecordController(AuthService auth, Mvp2RecordService records) {
        this.auth = auth;
        this.records = records;
    }

    @PostMapping("/api/student/records/training-idempotent")
    public ResponseEntity<Map<String, Object>> training(@RequestHeader(value = "Authorization", required = false) String header,
                                                        @RequestBody Map<String, Object> body) {
        return respond(records.submitTraining(auth.require(header), body));
    }

    @PostMapping("/api/student/records/meal-idempotent")
    public ResponseEntity<Map<String, Object>> meal(@RequestHeader(value = "Authorization", required = false) String header,
                                                    @RequestBody Map<String, Object> body) {
        return respond(records.submitMeal(auth.require(header), body));
    }

    private static ResponseEntity<Map<String, Object>> respond(Map<String, Object> result) {
        return Boolean.TRUE.equals(result.get("idempotentReplay"))
                ? ResponseEntity.ok(result)
                : ResponseEntity.status(201).body(result);
    }

    @PostMapping("/api/admin/scans/due-plans")
    public Map<String, Object> scan(@RequestHeader(value = "Authorization", required = false) String header,
                                    @RequestBody(required = false) Map<String, Object> body) {
        LocalDate date = body == null || body.get("scanDate") == null
                ? null : PlanService.parseDate(body.get("scanDate"));
        return records.scanDuePlans(auth.require(header), date);
    }

    @GetMapping("/api/admin/scans/due-plans")
    public Map<String, Object> scans(@RequestHeader(value = "Authorization", required = false) String header) {
        return records.listScans(auth.require(header));
    }
}
