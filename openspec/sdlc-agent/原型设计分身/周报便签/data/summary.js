(function () {
  window.__PROTO_DATA__ = Object.assign(window.__PROTO_DATA__ || {}, {
    summary: {
      code: 0,
      message: "ok",
      data: {
        currentId: "2026-12-07",
        byId: {
          "2026-12-07": {
            weekStart: "2026-12-07",
            weekEnd: "2026-12-11",
            generated: true,
            generatedAt: "2026-12-09T15:00:00+08:00",
            isSnapshot: false,
            note: "本周先保证提醒链路稳定，再完成汇总格式回归。下周继续关注锁屏恢复后的调度表现。",
            completed: [
              { id: "s-01", date: "2026-12-07", text: "梳理待办完成状态与周汇总联动" },
              { id: "s-02", date: "2026-12-08", text: "补齐节假日导入的重复年份处理" },
              { id: "s-03", date: "2026-12-08", text: "确认历史周汇总跨周修改后保持不变" },
              { id: "s-04", date: "2026-12-09", text: "联调周汇总备注保存与复制格式" }
            ],
            pending: [
              { id: "s-05", date: "2026-12-07", text: "准备周五版本回归检查清单" },
              { id: "s-06", date: "2026-12-09", text: "整理本周需求评审结论，补充异常流程" },
              { id: "s-07", date: "2026-12-09", text: "检查托盘提醒在锁屏恢复后的表现" }
            ]
          },
          "2026-11-30": {
            weekStart: "2026-11-30",
            weekEnd: "2026-12-04",
            generated: true,
            generatedAt: "2026-12-04T15:00:00+08:00",
            isSnapshot: true,
            note: "上一周快照：汇总生成后，原始待办的后续修改不再回写此页。",
            completed: [
              { id: "h-01", date: "2026-11-30", text: "完成本地数据结构评审" },
              { id: "h-02", date: "2026-12-02", text: "验证周五自动汇总时点" },
              { id: "h-03", date: "2026-12-04", text: "归档上一周评审材料" }
            ],
            pending: [
              { id: "h-04", date: "2026-12-03", text: "补充托盘退出确认文案" }
            ]
          },
          "2026-11-23": {
            weekStart: "2026-11-23",
            weekEnd: "2026-11-27",
            generated: true,
            generatedAt: "2026-11-27T15:00:00+08:00",
            isSnapshot: true,
            note: "完成首版使用路径走查，保留手动生成作为自动汇总失败时的出口。",
            completed: [
              { id: "h-11", date: "2026-11-24", text: "确定单文件本地存储方案" },
              { id: "h-12", date: "2026-11-26", text: "走查新增、完成与删除路径" }
            ],
            pending: []
          }
        }
      }
    }
  });
})();
