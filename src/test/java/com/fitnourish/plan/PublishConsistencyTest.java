package com.fitnourish.plan;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * 核心发布一致性：同一草稿并发发布只允许一个成功。
 * 不做完整 S03 并发/故障回滚验收，只验证该核心不变量。
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class PublishConsistencyTest {

    @Autowired
    private MockMvc mvc;

    @Autowired
    private ObjectMapper mapper;

    @Autowired
    private PlanRepository planRepository;

    private String bearer(String username) throws Exception {
        MvcResult result = mvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"" + username + "\",\"password\":\"demo1234\"}"))
                .andExpect(status().isOk()).andReturn();
        return "Bearer " + mapper.readTree(result.getResponse().getContentAsString()).get("token").asText();
    }

    @Test
    @DisplayName("并发发布同一草稿仅 1 个成功，数据库仅 1 个 published")
    void concurrentPublishSingleWinner() throws Exception {
        String admin = bearer("a001");
        String studentId = mapper.readTree(mvc.perform(post("/api/admin/accounts")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"concs\",\"password\":\"demo1234\",\"role\":\"学员\",\"displayName\":\"并发学员\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString()).get("id").asText();
        String coachId = mapper.readTree(mvc.perform(post("/api/admin/accounts")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"concc\",\"password\":\"demo1234\",\"role\":\"教练\",\"displayName\":\"并发教练\"}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString()).get("id").asText();
        mvc.perform(post("/api/admin/relationships")
                        .header("Authorization", admin)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"coachId\":\"" + coachId + "\",\"studentId\":\"" + studentId + "\"}"))
                .andExpect(status().isCreated());

        String coach = bearer("concc");
        String planId = mapper.readTree(mvc.perform(post("/api/coach/students/" + studentId + "/plans")
                        .header("Authorization", coach)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"trainingDate\":\"2026-12-01\",\"items\":[{\"exerciseId\":\"ACT-001\",\"sets\":3,\"reps\":10,\"weightKg\":12}]}"))
                .andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString()).get("id").asText();

        ExecutorService pool = Executors.newFixedThreadPool(2);
        CountDownLatch start = new CountDownLatch(1);
        List<Integer> statuses = Collections.synchronizedList(new ArrayList<>());
        for (int i = 0; i < 2; i++) {
            pool.submit(() -> {
                try {
                    start.await();
                    MvcResult result = mvc.perform(post("/api/coach/plans/" + planId + "/publish")
                                    .header("Authorization", coach))
                            .andReturn();
                    statuses.add(result.getResponse().getStatus());
                } catch (Exception ex) {
                    statuses.add(-1);
                }
            });
        }
        start.countDown();
        pool.shutdown();
        assertThat(pool.awaitTermination(30, TimeUnit.SECONDS)).isTrue();

        List<Integer> sorted = new ArrayList<>(statuses);
        Collections.sort(sorted);
        assertThat(sorted).containsExactly(200, 409);

        long published = planRepository
                .findByStudentIdAndStatusOrderByTrainingDateDescCreatedAtDesc(studentId, "published")
                .stream().filter(p -> p.id.equals(planId)).count();
        assertThat(published).isEqualTo(1);
        assertThat(planRepository.findById(planId).orElseThrow().status).isEqualTo("published");
    }
}
