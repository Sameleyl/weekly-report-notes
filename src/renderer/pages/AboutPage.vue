<template>
  <section class="settings-wrap">
    <div class="page-intro">
      <div>
        <p class="eyebrow">关于与署名</p>
        <h2>关于周报便签</h2>
        <p>单机离线运行的桌面待办、每日日报与周报便签工具，所有数据只保存在本机。</p>
      </div>
    </div>

    <section class="settings-group">
      <div class="settings-group-title">
        <h2>桌面宠物素材署名</h2>
        <p>桌面宠物的运行时思路与宠物包约定参考 dsh-pet 项目。</p>
      </div>
      <div>
        <div class="setting-row">
          <div class="setting-copy">
            <strong>dsh-pet</strong>
            <span>仓库：PC2005-cloud/dsh-pet（GitHub），默认宠物「蓝毛小女仆」</span>
          </div>
          <span class="tag">代码 MIT</span>
        </div>
        <div class="setting-row">
          <div class="setting-copy">
            <strong>宠物素材与形象许可</strong>
            <span>动画素材与「大肥鱼」形象采用 CC BY-NC-SA 4.0（署名 · 非商业性使用 · 相同方式共享）；不可用于任何形式的商业化，二创公开渠道发布需署名。</span>
          </div>
          <span class="tag">CC BY-NC-SA 4.0</span>
        </div>
      </div>
    </section>

    <section class="settings-group">
      <div class="settings-group-title">
        <h2>本地字体与授权</h2>
        <p>主程序采用两款开放字体，字体文件及许可随应用提供。</p>
      </div>
      <details class="font-license">
        <summary>霞鹜文楷 1.530 · SIL OFL 1.1</summary>
        <p>用于菜单、大标题与数值强调。来源：lxgw/LxgwWenKai。</p>
        <pre>{{ wenKaiLicense }}</pre>
      </details>
      <details class="font-license">
        <summary>朱雀仿宋 0.212 预览版 · SIL OFL 1.1</summary>
        <p>用于待办、日报、周报及其他正文。来源：TrionesType/zhuque。</p>
        <pre>{{ zhuqueLicense }}</pre>
      </details>
    </section>

    <section class="settings-group">
      <div class="settings-group-title">
        <h2>许可与离线说明</h2>
        <p>本页为静态内容，离线可见，不发起任何网络请求。</p>
      </div>
      <div>
        <div class="setting-row">
          <div class="setting-copy">
            <strong>代码许可</strong>
            <span>dsh-pet 代码采用 MIT 许可；本应用业务代码为本地应用代码。</span>
          </div>
        </div>
        <div class="setting-row">
          <div class="setting-copy">
            <strong>隐私与数据</strong>
            <span>待办、提醒、汇总、Agent 工作记录与宠物偏好保存在本机 SQLite；可选 MCP 仅在本机监听。</span>
          </div>
        </div>
      </div>
    </section>
  </section>
</template>

<script setup lang="ts"></script>

<script setup lang="ts">
import wenKaiLicense from '../assets/fonts/LXGW-WenKai-OFL.txt?raw'
import zhuqueLicense from '../assets/fonts/Zhuque-Fangsong-OFL.txt?raw'
</script>
