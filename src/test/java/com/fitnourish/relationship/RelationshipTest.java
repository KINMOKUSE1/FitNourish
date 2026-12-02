package com.fitnourish.relationship;

import com.fitnourish.auth.SessionStore;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * T04 读取契约测试 — AC-02-05 / AC-02-06 的状态与列表部分。
 *
 * 重要：关系门禁未定（谁能建立/结束、多教练规则），
 * 本测试只用样例数据验证"生效/已结束"状态的读取与授权查询，
 * 不验证真实建立/结束流程，不声称 AC-02-05/06 端到端通过。
 */
@SpringBootTest
@AutoConfigureMockMvc
class RelationshipTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private SessionStore sessions;

    private String token(String username, String role) {
        return "Bearer " + sessions.create(username, role);
    }

    /** AC-02-05 读取契约: C-001 生效负责学员列表含 T-001；T-001 负责教练为 C-001 */
    @Test
    @DisplayName("AC-02-05 读取契约: 生效关系双方列表正确")
    void ac0205_readContractActiveRelation() throws Exception {
        mockMvc.perform(get("/api/relationships/coach/me/students")
                        .header("Authorization", token("C-001", "教练")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.students").value(org.hamcrest.Matchers.hasItem("T-001")));

        mockMvc.perform(get("/api/relationships/student/me/coach")
                        .header("Authorization", token("T-001", "学员")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.coaches").value(org.hamcrest.Matchers.hasItem("C-001")));
    }

    /** AC-02-05 读取契约: C-002 仍无法访问 T-001 关系（无关教练） */
    @Test
    @DisplayName("AC-02-05 读取契约: 无关教练访问关系被拒")
    void ac0205_unrelatedCoachRejected() throws Exception {
        mockMvc.perform(get("/api/relationships/C-001/T-001")
                        .header("Authorization", token("C-002", "教练")))
                .andExpect(status().isForbidden());
    }

    /** AC-02-06 历史契约: 已结束关系仍可按授权查询，状态为"已结束"且时间不变 */
    @Test
    @DisplayName("AC-02-06 历史契约: 已结束关系可读且内容不变")
    void ac0206_endedRelationQueryable() throws Exception {
        mockMvc.perform(get("/api/relationships/C-002/T-002")
                        .header("Authorization", token("C-002", "教练")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("已结束"))
                .andExpect(jsonPath("$.createdAt").value("2026-10-15T10:00:00"));
    }
}
