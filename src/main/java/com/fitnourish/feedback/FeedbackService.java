package com.fitnourish.feedback;

import com.fitnourish.auth.Account;
import com.fitnourish.common.Access;
import com.fitnourish.common.ApiException;
import com.fitnourish.common.Ids;
import com.fitnourish.common.Roles;
import com.fitnourish.nutrition.NutritionAdvice;
import com.fitnourish.nutrition.NutritionRepository;
import com.fitnourish.plan.PlanRepository;
import com.fitnourish.plan.TrainingPlan;
import com.fitnourish.record.ExecutionRecord;
import com.fitnourish.record.RecordRepository;
import com.fitnourish.record.RecordService;
import com.fitnourish.relationship.RelationshipService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class FeedbackService {
    private final QuestionRepository questions;
    private final FeedbackRepository feedbacks;
    private final RecordRepository records;
    private final PlanRepository plans;
    private final NutritionRepository nutrition;
    private final RelationshipService relationships;

    public FeedbackService(QuestionRepository questions, FeedbackRepository feedbacks,
                           RecordRepository records, PlanRepository plans,
                           NutritionRepository nutrition, RelationshipService relationships) {
        this.questions = questions;
        this.feedbacks = feedbacks;
        this.records = records;
        this.plans = plans;
        this.nutrition = nutrition;
        this.relationships = relationships;
    }

    @Transactional
    public Map<String, Object> ask(Account student, String recordId, String content) {
        Access.requireRole(student, Roles.STUDENT);
        String text = content == null ? "" : content.trim();
        if (text.isEmpty()) {
            throw new ApiException(400, "VALIDATION", "内容不能为空");
        }
        ExecutionRecord record = records.findById(recordId)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "关联记录无效"));
        if (!record.studentId.equals(student.id)) {
            // 不泄露记录是否存在
            throw new ApiException(404, "NOT_FOUND", "关联记录无效");
        }
        if (RecordService.WEIGHT.equals(record.type)) {
            throw new ApiException(422, "VALIDATION", "体重记录不支持提问");
        }
        String coachId = coachOf(record);
        relationships.requireActiveRelationshipOrThrow(coachId, student.id);

        Question question = new Question();
        question.id = Ids.next("Q");
        question.recordId = record.id;
        question.studentId = student.id;
        question.content = text;
        question.createdAt = LocalDateTime.now();
        questions.save(question);
        return questionView(question);
    }

    @Transactional
    public Map<String, Object> reply(Account coach, String questionId, String content) {
        Access.requireRole(coach, Roles.COACH);
        String text = content == null ? "" : content.trim();
        if (text.isEmpty()) {
            throw new ApiException(400, "VALIDATION", "内容不能为空");
        }
        Question question = questions.findById(questionId)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "提问不存在"));
        if (!relationships.isActiveCoachOf(coach.id, question.studentId)) {
            if (relationships.wasCoachOf(coach.id, question.studentId)) {
                throw new ApiException(409, "RELATION_ENDED", "指导关系已结束");
            }
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
        Feedback feedback = new Feedback();
        feedback.id = Ids.next("F");
        feedback.questionId = question.id;
        feedback.coachId = coach.id;
        feedback.content = text;
        feedback.createdAt = LocalDateTime.now();
        feedbacks.save(feedback);
        return view(feedback);
    }

    public Map<String, Object> recordThread(Account requester, String recordId) {
        ExecutionRecord record = records.findById(recordId)
                .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "记录不存在"));
        if (Roles.STUDENT.equals(requester.role)) {
            Access.requireSelf(requester, record.studentId);
        } else if (Roles.COACH.equals(requester.role)) {
            relationships.requireHistoricalCoach(requester, record.studentId);
        } else {
            throw new ApiException(403, "FORBIDDEN", "管理员无权访问私人交流");
        }
        List<Map<String, Object>> list = questions.findByRecordIdOrderByCreatedAtAsc(recordId)
                .stream().map(this::questionView).toList();
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("recordId", recordId);
        body.put("questions", list);
        return body;
    }

    public Map<String, Object> studentHistory(Account student) {
        Access.requireRole(student, Roles.STUDENT);
        return Map.of("threads", threadsForStudent(student.id));
    }

    public Map<String, Object> coachHistory(Account coach, String studentId) {
        relationships.requireHistoricalCoach(coach, studentId);
        return Map.of("threads", threadsForStudent(studentId));
    }

    private List<Map<String, Object>> threadsForStudent(String studentId) {
        return questions.findByStudentIdOrderByCreatedAtAsc(studentId).stream()
                .map(this::questionView).toList();
    }

    private Map<String, Object> questionView(Question question) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", question.id);
        body.put("recordId", question.recordId);
        body.put("studentId", question.studentId);
        body.put("content", question.content);
        body.put("createdAt", question.createdAt);
        body.put("feedbacks", feedbacks.findByQuestionIdOrderByCreatedAtAsc(question.id)
                .stream().map(FeedbackService::view).toList());
        return body;
    }

    public static Map<String, Object> view(Feedback feedback) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", feedback.id);
        body.put("questionId", feedback.questionId);
        body.put("coachId", feedback.coachId);
        body.put("content", feedback.content);
        body.put("createdAt", feedback.createdAt);
        return body;
    }

    private String coachOf(ExecutionRecord record) {
        if (record.planId != null) {
            TrainingPlan plan = plans.findById(record.planId)
                    .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "关联记录无效"));
            return plan.coachId;
        }
        if (record.adviceId != null) {
            NutritionAdvice advice = nutrition.findById(record.adviceId)
                    .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "关联记录无效"));
            return advice.coachId;
        }
        throw new ApiException(422, "VALIDATION", "该记录不支持提问");
    }
}
