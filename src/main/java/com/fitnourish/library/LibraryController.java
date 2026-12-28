package com.fitnourish.library;

import com.fitnourish.auth.AuthService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
public class LibraryController {
    private final AuthService auth;
    private final LibraryService library;

    public LibraryController(AuthService auth, LibraryService library) {
        this.auth = auth;
        this.library = library;
    }

    @PostMapping("/api/admin/exercise-library")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> createExercise(@RequestHeader(value = "Authorization", required = false) String header,
                                              @RequestBody Map<String, Object> body) {
        return library.createExercise(auth.requireRole(header, "管理员"), body);
    }

    @PutMapping("/api/admin/exercise-library/{id}/enabled")
    public Map<String, Object> setExerciseEnabled(@RequestHeader(value = "Authorization", required = false) String header,
                                                  @PathVariable String id, @RequestBody Map<String, Object> body) {
        return library.setExerciseEnabled(auth.requireRole(header, "管理员"), id, bool(body.get("enabled")));
    }

    @GetMapping("/api/admin/exercise-library")
    public Map<String, Object> adminExercises(@RequestHeader(value = "Authorization", required = false) String header) {
        auth.requireRole(header, "管理员");
        return Map.of("items", library.exerciseItems(false));
    }

    @PostMapping("/api/admin/food-library")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> createFood(@RequestHeader(value = "Authorization", required = false) String header,
                                          @RequestBody Map<String, Object> body) {
        return library.createFood(auth.requireRole(header, "管理员"), body);
    }

    @PutMapping("/api/admin/food-library/{id}/enabled")
    public Map<String, Object> setFoodEnabled(@RequestHeader(value = "Authorization", required = false) String header,
                                              @PathVariable String id, @RequestBody Map<String, Object> body) {
        return library.setFoodEnabled(auth.requireRole(header, "管理员"), id, bool(body.get("enabled")));
    }

    @GetMapping("/api/admin/food-library")
    public Map<String, Object> adminFoods(@RequestHeader(value = "Authorization", required = false) String header) {
        auth.requireRole(header, "管理员");
        return Map.of("items", library.foodItems(false));
    }

    @GetMapping("/api/public/exercise-library")
    public Map<String, Object> publicExercises(@RequestHeader(value = "Authorization", required = false) String header) {
        auth.require(header);
        return Map.of("items", library.exerciseItems(true));
    }

    @GetMapping("/api/public/food-library")
    public Map<String, Object> publicFoods(@RequestHeader(value = "Authorization", required = false) String header) {
        auth.require(header);
        return Map.of("items", library.foodItems(true));
    }

    @PostMapping("/api/coach/templates")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> createTemplate(@RequestHeader(value = "Authorization", required = false) String header,
                                              @RequestBody Map<String, Object> body) {
        return library.createTemplate(auth.require(header), body);
    }

    @GetMapping("/api/coach/templates")
    public Map<String, Object> templates(@RequestHeader(value = "Authorization", required = false) String header) {
        List<Map<String, Object>> list = library.templatesOf(auth.require(header));
        return Map.of("templates", list);
    }

    @PutMapping("/api/coach/templates/{id}/status")
    public Map<String, Object> setTemplateStatus(@RequestHeader(value = "Authorization", required = false) String header,
                                                 @PathVariable String id, @RequestBody Map<String, Object> body) {
        return library.setTemplateStatus(auth.require(header), id, String.valueOf(body.get("status")));
    }

    private static boolean bool(Object value) {
        return value instanceof Boolean b ? b : Boolean.parseBoolean(String.valueOf(value));
    }
}
