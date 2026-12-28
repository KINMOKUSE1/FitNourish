package com.fitnourish.photo;

import com.fitnourish.auth.AuthService;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
public class PhotoController {
    private final AuthService auth;
    private final PhotoService photos;

    public PhotoController(AuthService auth, PhotoService photos) {
        this.auth = auth;
        this.photos = photos;
    }

    @PostMapping("/api/student/photos")
    @ResponseStatus(HttpStatus.CREATED)
    public Map<String, Object> upload(@RequestHeader(value = "Authorization", required = false) String header,
                                      @RequestBody Map<String, Object> body) {
        LocalDate date = body.get("recordDate") == null ? null :
                LocalDate.parse(String.valueOf(body.get("recordDate")));
        return photos.upload(auth.require(header), date, str(body.get("storageKey")));
    }

    @GetMapping("/api/student/photos")
    public List<Map<String, Object>> myPhotos(@RequestHeader(value = "Authorization", required = false) String header) {
        return photos.myPhotos(auth.require(header));
    }

    @PostMapping("/api/student/photos/{photoId}/grants")
    public Map<String, Object> grant(@RequestHeader(value = "Authorization", required = false) String header,
                                     @PathVariable String photoId, @RequestBody Map<String, Object> body) {
        return photos.grant(auth.require(header), photoId, str(body.get("coachId")));
    }

    @PostMapping("/api/student/photos/{photoId}/grants/revoke")
    public Map<String, Object> revoke(@RequestHeader(value = "Authorization", required = false) String header,
                                      @PathVariable String photoId, @RequestBody Map<String, Object> body) {
        return photos.revoke(auth.require(header), photoId, str(body.get("coachId")));
    }

    @GetMapping("/api/student/photos/{photoId}/grants")
    public List<Map<String, Object>> grantsOf(@RequestHeader(value = "Authorization", required = false) String header,
                                              @PathVariable String photoId) {
        return photos.grantsOf(auth.require(header), photoId);
    }

    @GetMapping("/api/photos/{photoId}")
    public Map<String, Object> photo(@RequestHeader(value = "Authorization", required = false) String header,
                                     @PathVariable String photoId) {
        return photos.photo(auth.require(header), photoId);
    }

    @GetMapping("/api/photos/compare")
    public Map<String, Object> compare(@RequestHeader(value = "Authorization", required = false) String header,
                                       @RequestParam("studentId") String studentId,
                                       @RequestParam(value = "from", required = false)
                                       @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
                                       @RequestParam(value = "to", required = false)
                                       @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to) {
        return photos.compare(auth.require(header), studentId, from, to);
    }

    private static String str(Object value) { return value == null ? null : String.valueOf(value); }
}
