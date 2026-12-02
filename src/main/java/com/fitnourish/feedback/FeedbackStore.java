package com.fitnourish.feedback;

import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** T11 提问与反馈存储（演示级，内存）。提问关联记录，反馈关联提问，各自作者与时间独立保存。 */
@Component
public class FeedbackStore {

    public static class Question {
        public String id;
        public String recordId;
        public String author;
        public String time;
        public String content;
        public String reply;
        public String replyAuthor;
        public String replyTime;

        Question(String id, String recordId, String author, String time, String content) {
            this.id = id; this.recordId = recordId; this.author = author;
            this.time = time; this.content = content;
        }
    }

    private final List<Question> questions = new ArrayList<>();

    /** 学员提问（AC-07-01）。 */
    public Question ask(String recordId, String author, String time, String content) {
        Question q = new Question("Q-" + String.format("%03d", questions.size() + 1),
                recordId, author, time, content);
        questions.add(q);
        return q;
    }

    /** 教练回复（AC-07-02）：关联提问，独立保存回复人与时间。 */
    public Question reply(String qid, String replyAuthor, String replyTime, String content) {
        for (Question q : questions) {
            if (q.id.equals(qid)) {
                q.reply = content;
                q.replyAuthor = replyAuthor;
                q.replyTime = replyTime;
                return q;
            }
        }
        return null;
    }

    /** 授权历史：本人或教练可见（演示按角色放开教练）。 */
    public List<Map<String, Object>> listFor(String username, boolean coach) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Question q : questions) {
            if (coach || q.author.equals(username)) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", q.id); m.put("recordId", q.recordId);
                m.put("question", q.content); m.put("author", q.author); m.put("time", q.time);
                m.put("reply", q.reply); m.put("replyAuthor", q.replyAuthor); m.put("replyTime", q.replyTime);
                out.add(m);
            }
        }
        return out;
    }
}
