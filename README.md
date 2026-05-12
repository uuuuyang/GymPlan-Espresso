# GymPlan Espresso Personalized MVP

一个零依赖的本地 Demo，围绕“历史反馈驱动的个性化训练计划”实现了这一版 MVP：

- 个人训练档案读取与编辑
- 基于身体限制和训练历史的计划生成
- 动作级重量 / 组数 / 次数建议
- 训练前 30 分钟提醒时间计算
- Bark 推送提醒
- 训练后动作级反馈记录
- 历史记录回写，供下次计划继续使用

## 本地启动

```powershell
node server.js
```

启动后访问：

```text
http://localhost:3000
```

## 主要数据文件

- [user_profile_seed.json](D:\D桌面\健身demo\user_profile_seed.json)
- [exercise_library_seed.json](D:\D桌面\健身demo\exercise_library_seed.json)
- [adjustment_rules.json](D:\D桌面\健身demo\adjustment_rules.json)
- [sample_workout_logs.json](D:\D桌面\健身demo\sample_workout_logs.json)
- [bark_config.json](D:\D桌面\健身demo\bark_config.json)

## 主要接口

- `GET /api/profile`
- `POST /api/profile`
- `POST /api/parse-query`
- `POST /api/training-plans`
- `POST /api/parse-feedback`
- `POST /api/workout-feedback`
- `POST /api/reminders`
- `GET /api/history`
- `GET /api/exercises`
- `GET /api/rules`
- `GET /api/health`
