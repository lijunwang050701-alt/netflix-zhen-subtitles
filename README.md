# Netflix 中英双语 · Apple TV（Shadowrocket）

给 Apple TV 上的 Netflix 加「简体中文翻译 + 英文原字幕」的 Shadowrocket 模块，用来替代在 tvOS 上会让 Netflix 无法播放的 DualSubs: Netflix。

## 为什么官方模块在 Apple TV 上放不了

tvOS 版 Netflix 的字幕是一个带 `NOTE SegmentIndex` 索引的 WebVTT 文件，播放器按字节范围（HTTP 206）一段一段地取。改写后的字幕只要比原来长一个字节，范围和长度就对不上，播放器会直接报错。

本模块在请求阶段自己取回那一段字幕，翻译后重新排版，保证**每一段的字节数和原来完全一样**：

1. 先试双语：保留原排版 → 精简元数据 → 去掉定位信息的标准排版；
2. 双语放不下，就只显示中文（同样三种排版）；
3. 还放不下，保留原字幕，不会让播放失败。

出任何错（翻译超时、Google 返回异常等），都会原样返回原字幕。

## 安装

1. 在 Apple TV 的 Shadowrocket：配置 → 模块 → 添加，填入
   `https://raw.githubusercontent.com/lijunwang050701-alt/netflix-zhen-subtitles/main/modules/Netflix.ZhEn.srmodule`
2. 以后要换仓库，运行 `python3 tools/build.py --repo 用户名/仓库名` 重新生成模块。
3. **停用 DualSubs: Netflix**，只启用这一份 Netflix 翻译模块。HTTPS 解密要开着、证书要信任（你已经弄好了）。
4. 在 Netflix 里播放影片，并在字幕菜单里**选英文字幕**：模块翻译的是当前选中的那条字幕。

## 可调参数

在模块文本里 `argument=` 这一行修改：

| 参数 | 默认 | 可选 |
| --- | --- | --- |
| `Position` | `zh-first`（中文在上） | `original-first`（英文在上） |
| `Layout` | `bilingual`（双语，放不下自动改中文） | `zh-only`（只显示中文） |
| `SourceLanguage` | `AUTO` | `EN`、`JA`、`KO`、`FR`、`ES` 等 |

如果选的就是中文字幕，模块不做任何处理。

## 已知限制

- 没有缓存：每次拖动进度条重新加载某一段，都会重新翻译这一段。
- 翻译用的是 Google 的免费 gtx 接口，非官方，偶尔可能限流；失败时显示原字幕。
- 标准排版会去掉字幕的定位信息，字幕统一显示在底部中间。
- 在模拟的 Netflix 分段字幕上测试通过（`tests/harness.cjs`），尚未在真机上验证。

## 测试

```sh
node tests/harness.cjs dist/Netflix.ZhEn.bundle.js
```

## 许可

基于 [Netflix-ZhAr-Subtitles](https://github.com/Ameder0201/Netflix-ZhAr-Subtitles)（MIT，© 2026 Ameder0201）修改，见 `LICENSE` 和 `NOTICE`。与 Netflix、DualSubs、Shadowrocket 无关。
