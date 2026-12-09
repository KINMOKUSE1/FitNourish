package com.fitnourish.nutrition;

import com.fitnourish.auth.AuthService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
public class NutritionController {
    private final AuthService auth;
    private final NutritionService nutrition;
    private final AiNutritionService ai;

    public NutritionController(AuthService auth, NutritionService nutrition, AiNutritionService ai) {
        this.auth = auth;
        this.nutrition = nutrition;
        this.ai = ai;
    }

    @PostMapping("/api/coach/students/{studentId}/nutrition")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> create(@RequestHeader(value = "Authorization", required = false) String header,
                                      @PathVariable String studentId, @RequestBody Map<String, Object> body) {
        return nutrition.create(auth.require(header), studentId, body);
    }

    @PutMapping("/api/coach/nutrition/{id}")
    public Map<String, Object> update(@RequestHeader(value = "Authorization", required = false) String header,
                                      @PathVariable String id, @RequestBody Map<String, Object> body) {
        return nutrition.update(auth.require(header), id, body);
    }

    @PostMapping("/api/coach/nutrition/{id}/publish")
    public Map<String, Object> publish(@RequestHeader(value = "Authorization", required = false) String header,
                                       @PathVariable String id) {
        return nutrition.publish(auth.require(header), id);
    }

    @PostMapping("/api/coach/nutrition/{id}/discard")
    public Map<String, Object> discard(@RequestHeader(value = "Authorization", required = false) String header,
                                       @PathVariable String id) {
        return nutrition.discard(auth.require(header), id);
    }

    @PostMapping("/api/coach/nutrition/{id}/adopt-as-manual")
    public Map<String, Object> adopt(@RequestHeader(value = "Authorization", required = false) String header,
                                     @PathVariable String id) {
        return nutrition.adoptAsManual(auth.require(header), id);
    }

    @GetMapping("/api/coach/students/{studentId}/nutrition")
    public Map<String, Object> history(@RequestHeader(value = "Authorization", required = false) String header,
                                       @PathVariable String studentId) {
        return nutrition.history(auth.require(header), studentId);
    }

    @GetMapping("/api/student/nutrition")
    public Map<String, Object> studentList(@RequestHeader(value = "Authorization", required = false) String header) {
        return nutrition.studentList(auth.require(header));
    }

    @GetMapping("/api/student/nutrition/{id}")
    public Map<String, Object> studentGet(@RequestHeader(value = "Authorization", required = false) String header,
                                          @PathVariable String id) {
        return nutrition.studentGet(auth.require(header), id);
    }

    @PostMapping("/api/coach/students/{studentId}/nutrition/ai-draft")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> aiDraft(@RequestHeader(value = "Authorization", required = false) String header,
                                       @PathVariable String studentId, @RequestBody(required = false) Map<String, Object> body) {
        String prompt = body == null || body.get("prompt") == null ? null : String.valueOf(body.get("prompt"));
        return ai.generate(auth.require(header), studentId, prompt);
    }
}
