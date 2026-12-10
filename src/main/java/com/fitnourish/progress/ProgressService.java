package com.fitnourish.progress;

import com.fitnourish.auth.Account;
import com.fitnourish.common.Access;
import com.fitnourish.common.ApiException;
import com.fitnourish.common.Roles;
import com.fitnourish.feedback.Feedback;
import com.fitnourish.feedback.FeedbackRepository;
import com.fitnourish.feedback.Question;
import com.fitnourish.feedback.QuestionRepository;
import com.fitnourish.plan.PlanItemRepository;
import com.fitnourish.plan.PlanRepository;
import com.fitnourish.plan.PlanService;
import com.fitnourish.plan.TrainingPlan;
import com.fitnourish.plan.TrainingPlanItem;
import com.fitnourish.record.ExecutionRecord;
import com.fitnourish.record.RecordRepository;
import com.fitnourish.record.RecordService;
import com.fitnourish.relationship.RelationshipService;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@Service
public class ProgressService {
    private final PlanRepository plans;
    private final PlanItemRepository planItems;
    private final RecordRepository records;
    private final QuestionRepository questions;
    private final FeedbackRepository feedbacks;
    private final RelationshipService relationships;
    private final PlanService planService;

    public ProgressService(PlanRepository plans, PlanItemRepository planItems, RecordRepository records,
                           QuestionRepository questions, FeedbackRepository feedbacks,
                           RelationshipService relationships, PlanService planService) {
        this.plans = plans;
        this.planItems = planItems;
        this.records = records;
        this.questions = questions;
        this.feedbacks = feedbacks;
        this.relationships = relationships;
        this.planService = planService;
    }

    public Map<String, Object> student(Account student, String planId, String requestedStudentId) {
        Access.requireRole(student, Roles.STUDENT);
        if (requestedStudentId != null && !requestedStudentId.isBlank()
                && !requestedStudentId.equals(student.id)) {
            throw new ApiException(403, "FORBIDDEN", "权限不足");
        }
        return build(student.id, planId, false);
    }

    public Map<String, Object> coach(Account coach, String studentId, String planId) {
        relationships.requireActiveCoach(coach, studentId);
        return build(studentId, planId, true);
    }

    private Map<String, Object> build(String studentId, String requestedPlanId, boolean coachView) {
        List<TrainingPlan> published = plans
                .findByStudentIdAndStatusOrderByTrainingDateDescCreatedAtDesc(studentId, PlanService.PUBLISHED);

        TrainingPlan target = null;
        if (requestedPlanId != null && !requestedPlanId.isBlank()) {
            target = plans.findById(requestedPlanId)
                    .orElseThrow(() -> new ApiException(404, "NOT_FOUND", "计划不存在"));
            if (!target.studentId.equals(studentId) || !PlanService.PUBLISHED.equals(target.status)) {
                throw new ApiException(403, "FORBIDDEN", "权限不足");
            }
        } else if (!published.isEmpty()) {
            target = published.get(0);
        }

        Integer requiredSets = null;
        Integer completedSets = null;
        Integer rate = null;
        String completionMessage = null;
        if (target == null) {
            completionMessage = "暂无执行记录";
        } else {
            List<TrainingPlanItem> items = planItems.findByPlanIdOrderBySortOrderAsc(target.id);
            requiredSets = items.stream().mapToInt(i -> i.sets).sum();
            List<ExecutionRecord> trainingRecords = records
                    .findByPlanIdAndStudentIdOrderByCreatedAtAsc(target.id, studentId);
            if (trainingRecords.isEmpty()) {
                completionMessage = "暂无执行记录";
                completedSets = 0;
            } else {
                completedSets = trainingRecords.stream()
                        .mapToInt(r -> r.completedSets == null ? 0 : r.completedSets).sum();
                if (requiredSets > 0) {
                    rate = (int) Math.round(completedSets * 100.0 / requiredSets);
                } else {
                    completionMessage = "暂无执行记录";
                }
            }
        }

        Map<String, Object> weight = weightChange(studentId);
        List<Map<String, Object>> history = new ArrayList<>();
        for (TrainingPlan plan : published) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("plan", planService.view(plan));
            List<ExecutionRecord> planRecords = records
                    .findByPlanIdAndStudentIdOrderByCreatedAtAsc(plan.id, studentId);
            entry.put("records", planRecords.stream().map(RecordService::view).toList());
            List<Map<String, Object>> questionViews = new ArrayList<>();
            for (ExecutionRecord record : planRecords) {
                for (Question question : questions.findByRecordIdOrderByCreatedAtAsc(record.id)) {
                    questionViews.add(questionView(question));
                }
            }
            entry.put("questions", questionViews);
            history.add(entry);
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("studentId", studentId);
        body.put("planId", target == null ? null : target.id);
        body.put("completionRate", rate);
        body.put("requiredSets", requiredSets);
        body.put("completedSets", completedSets);
        body.put("completionMessage", completionMessage);
        body.put("weight", weight);
        body.put("history", history);
        body.put("coachView", coachView);
        return body;
    }

    private Map<String, Object> weightChange(String studentId) {
        List<ExecutionRecord> weights = records
                .findByStudentIdAndTypeOrderByRecordDateAscCreatedAtAsc(studentId, RecordService.WEIGHT);
        Map<String, Object> body = new LinkedHashMap<>();
        if (weights.size() < 2) {
            body.put("start", null);
            body.put("end", null);
            body.put("change", null);
            body.put("message", "数据不足");
            return body;
        }
        double start = weights.get(0).weightKg;
        double end = weights.get(weights.size() - 1).weightKg;
        body.put("start", start);
        body.put("end", end);
        body.put("change", Math.round((end - start) * 100.0) / 100.0);
        body.put("message", null);
        return body;
    }

    private Map<String, Object> questionView(Question question) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("id", question.id);
        body.put("recordId", question.recordId);
        body.put("studentId", question.studentId);
        body.put("content", question.content);
        body.put("createdAt", question.createdAt);
        List<Map<String, Object>> list = new ArrayList<>();
        for (Feedback feedback : feedbacks.findByQuestionIdOrderByCreatedAtAsc(question.id)) {
            Map<String, Object> f = new LinkedHashMap<>();
            f.put("id", feedback.id);
            f.put("questionId", feedback.questionId);
            f.put("coachId", feedback.coachId);
            f.put("content", feedback.content);
            f.put("createdAt", feedback.createdAt);
            list.add(f);
        }
        body.put("feedbacks", list);
        return body;
    }
}
