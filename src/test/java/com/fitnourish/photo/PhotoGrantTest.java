package com.fitnourish.photo;

import com.fitnourish.auth.Account;
import com.fitnourish.auth.AccountRepository;
import com.fitnourish.common.ApiException;
import com.fitnourish.common.Ids;
import com.fitnourish.support.ApiTestBase;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDateTime;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class PhotoGrantTest extends ApiTestBase {
    @Autowired
    private PhotoService photoService;
    @Autowired
    private AccountRepository accounts;
    @Autowired
    private ProgressPhotoRepository photos;
    @Autowired
    private PhotoGrantRepository grants;
    @Autowired
    private PlatformTransactionManager txManager;

    /** 清理 NOT_SUPPORTED 并发测试提交的记录，避免污染共享内存库 */
    @AfterEach
    void cleanCommittedPhotos() {
        TransactionTemplate tx = new TransactionTemplate(txManager);
        tx.executeWithoutResult(s -> {
            grants.deleteAll();
            photos.deleteAll();
        });
    }

    private String upload(String token, String date, String key) throws Exception {
        return json(mvc.perform(post("/api/student/photos")
                        .header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"recordDate\":\"" + date + "\",\"storageKey\":\"" + key + "\"}"))
                .andExpect(status().isCreated())
                .andReturn()).get("id").asText();
    }

    private void grant(String token, String photoId, String coachId) throws Exception {
        mvc.perform(post("/api/student/photos/" + photoId + "/grants")
                        .header("Authorization", token)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"coachId\":\"" + coachId + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("GRANTED"));
    }

    @Test
    void uploadGrantCompareAndUnauthorizedRead() throws Exception {
        String student = bearer("t001");
        String coach = bearer("c001");
        String otherCoach = bearer("c002");
        String admin = bearer("a001");

        String photo1 = upload(student, "2026-12-20", "progress/2026-12-20-front.jpg");
        String photo2 = upload(student, "2026-12-27", "progress/2026-12-27-front.jpg");

        // 学员本人可看全部照片
        mvc.perform(get("/api/photos/compare").param("studentId", "T-001")
                        .header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.photos.length()").value(2));
        // 未逐张授权，负责教练不可见；管理员与非负责教练一律 403
        mvc.perform(get("/api/photos/" + photo1).header("Authorization", coach))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/photos/" + photo1).header("Authorization", admin))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/photos/" + photo1).header("Authorization", otherCoach))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/photos/compare").param("studentId", "T-001")
                        .header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.photos.length()").value(0));

        // 逐张授权：仅 photo1 对 c001 可见
        grant(student, photo1, "C-001");
        mvc.perform(get("/api/photos/" + photo1).header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(photo1));
        mvc.perform(get("/api/photos/" + photo2).header("Authorization", coach))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/photos/compare").param("studentId", "T-001")
                        .header("Authorization", coach))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.photos.length()").value(1))
                .andExpect(jsonPath("$.photos[0].id").value(photo1));
        mvc.perform(get("/api/photos/" + photo1).header("Authorization", otherCoach))
                .andExpect(status().isForbidden());

        // 撤销 photo1 不影响 photo2 的独立授权
        grant(student, photo2, "C-001");
        mvc.perform(post("/api/student/photos/" + photo1 + "/grants/revoke")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"coachId\":\"C-001\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("REVOKED"));
        mvc.perform(get("/api/photos/" + photo1).header("Authorization", coach))
                .andExpect(status().isForbidden());
        mvc.perform(get("/api/photos/" + photo2).header("Authorization", coach))
                .andExpect(status().isOk());
    }

    @Test
    void grantAndRevokeAreIdempotentAndReuseUniqueRow() throws Exception {
        String student = bearer("t001");
        String photoId = upload(student, "2026-12-21", "progress/2026-12-21.jpg");

        grant(student, photoId, "C-001");
        String firstGrantId = json(mvc.perform(get("/api/student/photos/" + photoId + "/grants")
                        .header("Authorization", student))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andReturn()).get(0).get("id").asText();

        // 重复授权复用同一行，不产生重复授权
        grant(student, photoId, "C-001");
        assertEquals(1, grants.findByPhotoIdOrderByCreatedAtAsc(photoId).size());

        String revoke = "{\"coachId\":\"C-001\"}";
        mvc.perform(post("/api/student/photos/" + photoId + "/grants/revoke")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON).content(revoke))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REVOKED"));
        mvc.perform(post("/api/student/photos/" + photoId + "/grants/revoke")
                        .header("Authorization", student)
                        .contentType(MediaType.APPLICATION_JSON).content(revoke))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("REVOKED"));

        // 终态释放后重新授权：复用原唯一行，不再插入新行
        grant(student, photoId, "C-001");
        var rows = grants.findByPhotoIdOrderByCreatedAtAsc(photoId);
        assertEquals(1, rows.size());
        assertEquals(firstGrantId, rows.get(0).id);
        assertEquals("GRANTED", rows.get(0).status);
    }

    /**
     * ADR-002 方案 A 并发验证：线程 B 先持事务插入未提交的同 (photo_id, granted_to_id) 行，
     * 线程 A 的 service.grant() 先查守卫看不到未提交行，saveAndFlush 撞唯一约束 → 409 PHOTO_GRANT_CONFLICT。
     * 断言恰好 1 成功 + 1 个 409，且终态释放后重建成功。
     */
    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void concurrentGrantYieldsExactlyOneSuccessAndOneConflict() throws Exception {
        String student = bearer("t001");
        String photoId = upload(student, "2026-12-22", "progress/2026-12-22.jpg");
        Account owner = accounts.findById("T-001").orElseThrow();
        TransactionTemplate tx = new TransactionTemplate(txManager);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            CountDownLatch inserted = new CountDownLatch(1);
            Future<String> holder = pool.submit(() -> {
                tx.executeWithoutResult(s -> {
                    PhotoGrant row = new PhotoGrant();
                    row.id = Ids.next("PG");
                    row.photoId = photoId;
                    row.grantedToId = "C-001";
                    row.status = PhotoService.GRANTED;
                    row.grantedAt = LocalDateTime.now();
                    grants.saveAndFlush(row);
                    inserted.countDown();
                    try {
                        Thread.sleep(300);
                    } catch (InterruptedException e) {
                        Thread.currentThread().interrupt();
                    }
                });
                return "OK";
            });

            inserted.await();
            Future<String> contender = pool.submit(() -> {
                try {
                    tx.executeWithoutResult(s -> photoService.grant(owner, photoId, "C-001"));
                    return "OK";
                } catch (ApiException e) {
                    return e.status + ":" + e.code;
                }
            });
            assertEquals("OK", holder.get());
            assertEquals("409:PHOTO_GRANT_CONFLICT", contender.get());
        } finally {
            pool.shutdownNow();
        }
        assertEquals(1, grants.findByPhotoIdOrderByCreatedAtAsc(photoId).size());
        // 终态释放重建
        tx.executeWithoutResult(s -> photoService.revoke(owner, photoId, "C-001"));
        assertEquals(1, grants.findByPhotoIdOrderByCreatedAtAsc(photoId).size());
        tx.executeWithoutResult(s -> photoService.grant(owner, photoId, "C-001"));
        assertEquals(PhotoService.GRANTED, grants.findByPhotoIdOrderByCreatedAtAsc(photoId).get(0).status);
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void concurrentGrantToDifferentCoachesBothSucceed() throws Exception {
        String student = bearer("t001");
        String photoId = upload(student, "2026-12-23", "progress/2026-12-23.jpg");
        Account owner = accounts.findById("T-001").orElseThrow();
        TransactionTemplate tx = new TransactionTemplate(txManager);
        ExecutorService pool = Executors.newFixedThreadPool(2);
        try {
            CountDownLatch gate = new CountDownLatch(1);
            Future<String> f1 = pool.submit(() -> {
                gate.await();
                tx.executeWithoutResult(s -> photoService.grant(owner, photoId, "C-001"));
                return "OK";
            });
            Future<String> f2 = pool.submit(() -> {
                gate.await();
                tx.executeWithoutResult(s -> photoService.grant(owner, photoId, "C-002"));
                return "OK";
            });
            gate.countDown();
            assertEquals("OK", f1.get());
            assertEquals("OK", f2.get());
        } finally {
            pool.shutdownNow();
        }
        assertEquals(2, grants.findByPhotoIdOrderByCreatedAtAsc(photoId).size());
    }
}
