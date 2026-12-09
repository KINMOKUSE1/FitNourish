package com.fitnourish.plan;

import com.fitnourish.auth.AuthService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
public class PlanController {
    private final AuthService auth;
    private final PlanService plans;
    private final AiTrainingService ai;

    public PlanController(AuthService auth, PlanService plans, AiTrainingService ai) {
        this.auth = auth;
        this.plans = plans;
        this.ai = ai;
    }

    @PostMapping("/api/coach/students/{studentId}/plans")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> create(@RequestHeader(value = "Authorization", required = false) String header,
                                      @PathVariable String studentId, @RequestBody Map<String, Object> body) {
        return plans.create(auth.require(header), studentId, body);
    }

    @PutMapping("/api/coach/plans/{id}")
    public Map<String, Object> update(@RequestHeader(value = "Authorization", required = false) String header,
                                      @PathVariable String id, @RequestBody Map<String, Object> body) {
        return plans.update(auth.require(header), id, body);
    }

    @PostMapping("/api/coach/plans/{id}/publish")
    public Map<String, Object> publish(@RequestHeader(value = "Authorization", required = false) String header,
                                       @PathVariable String id) {
        return plans.publish(auth.require(header), id);
    }

    @PostMapping("/api/coach/plans/{id}/discard")
    public Map<String, Object> discard(@RequestHeader(value = "Authorization", required = false) String header,
                                       @PathVariable String id) {
        return plans.discard(auth.require(header), id);
    }

    @PostMapping("/api/coach/plans/{id}/adopt-as-manual")
    public Map<String, Object> adopt(@RequestHeader(value = "Authorization", required = false) String header,
                                     @PathVariable String id) {
        return plans.adoptAsManual(auth.require(header), id);
    }

    @GetMapping("/api/coach/students/{studentId}/plans")
    public Map<String, Object> history(@RequestHeader(value = "Authorization", required = false) String header,
                                       @PathVariable String studentId) {
        return plans.history(auth.require(header), studentId);
    }

    @GetMapping("/api/student/plans")
    public Map<String, Object> studentPlans(@RequestHeader(value = "Authorization", required = false) String header) {
        return plans.studentPlans(auth.require(header));
    }

    @GetMapping("/api/student/plans/{id}")
    public Map<String, Object> studentPlan(@RequestHeader(value = "Authorization", required = false) String header,
                                           @PathVariable String id) {
        return plans.studentPlan(auth.require(header), id);
    }

    @PostMapping("/api/coach/students/{studentId}/plans/ai-draft")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> aiDraft(@RequestHeader(value = "Authorization", required = false) String header,
                                       @PathVariable String studentId, @RequestBody(required = false) Map<String, Object> body) {
        String prompt = body == null || body.get("prompt") == null ? null : String.valueOf(body.get("prompt"));
        return ai.generate(auth.require(header), studentId, prompt);
    }
}
