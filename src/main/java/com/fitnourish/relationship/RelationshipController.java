package com.fitnourish.relationship;

import com.fitnourish.auth.AuthService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
public class RelationshipController {
    private final AuthService auth;
    private final RelationshipService relationships;

    public RelationshipController(AuthService auth, RelationshipService relationships) {
        this.auth = auth;
        this.relationships = relationships;
    }

    @PostMapping("/api/admin/relationships")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> establish(@RequestHeader(value = "Authorization", required = false) String header,
                                         @RequestBody Map<String, Object> body) {
        return relationships.establish(auth.require(header), str(body.get("coachId")), str(body.get("studentId")));
    }

    @PostMapping("/api/relationships/{id}/end")
    public Map<String, Object> end(@RequestHeader(value = "Authorization", required = false) String header,
                                   @PathVariable String id) {
        return relationships.end(auth.require(header), id);
    }

    @GetMapping("/api/relationships/coach/me/students")
    public Map<String, Object> students(@RequestHeader(value = "Authorization", required = false) String header) {
        List<Map<String, Object>> list = relationships.studentsOf(auth.require(header));
        return Map.of("students", list);
    }

    @GetMapping("/api/relationships/student/me/coach")
    public Map<String, Object> coach(@RequestHeader(value = "Authorization", required = false) String header) {
        return relationships.coachOf(auth.require(header));
    }

    private static String str(Object value) { return value == null ? null : String.valueOf(value); }
}
