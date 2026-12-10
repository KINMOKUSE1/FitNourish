package com.fitnourish.record;

import com.fitnourish.auth.AuthService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
public class RecordController {
    private final AuthService auth;
    private final RecordService records;

    public RecordController(AuthService auth, RecordService records) {
        this.auth = auth;
        this.records = records;
    }

    @PostMapping("/api/student/records/training")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> training(@RequestHeader(value = "Authorization", required = false) String header,
                                        @RequestBody Map<String, Object> body) {
        return records.submitTraining(auth.require(header), body);
    }

    @PostMapping("/api/student/records/meal")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> meal(@RequestHeader(value = "Authorization", required = false) String header,
                                    @RequestBody Map<String, Object> body) {
        return records.submitMeal(auth.require(header), body);
    }

    @PostMapping("/api/student/records/weight")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> weight(@RequestHeader(value = "Authorization", required = false) String header,
                                      @RequestBody Map<String, Object> body) {
        return records.submitWeight(auth.require(header), body);
    }

    @GetMapping("/api/student/records")
    public Map<String, Object> mine(@RequestHeader(value = "Authorization", required = false) String header) {
        return records.mine(auth.require(header));
    }

    @GetMapping("/api/records/{id}")
    public Map<String, Object> get(@RequestHeader(value = "Authorization", required = false) String header,
                                   @PathVariable String id) {
        return records.get(auth.require(header), id);
    }

    @GetMapping("/api/coach/students/{studentId}/records")
    public Map<String, Object> coachList(@RequestHeader(value = "Authorization", required = false) String header,
                                         @PathVariable String studentId) {
        return records.coachList(auth.require(header), studentId);
    }
}
