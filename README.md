# 万古恒卷

沿朝代长卷走进文物展馆，旋转器物、翻看知识卡，体验铜爵温酒和编钟奏乐。展馆收录从夏到清的 11 个朝代和 44 件展品。可使用摄像头手势，也可用鼠标和键盘操作。

## 在本机运行

安装 Node.js 22.12 或更新版本，在仓库根目录打开两个终端。第一个终端执行：

```sh
npm ci
npm run backend
```

第二个终端执行：

```sh
npm run dev
```

打开 [本地展馆](http://localhost:5173)。前端用 Vite 启动，API 经代理连接到本机 8000 端口。本地后端使用内存数据，重启会清空服务端记录。模型与手势识别资源随仓库提供。

## 测试和构建

```sh
npm test
npm run build
npm run preview
```

保留后端终端，打开预览命令显示的地址。普通构建把模型和手势资源复制到 `dist/`。部署到 Qoder Sites 时使用 `npm run build:sites`，并将 `public/models/*.glb` 和 `public/mediapipe/models/*.task` 分别上传到站点 Storage 的 `models/` 和 `mediapipe/` 路径。业务 API 入口和数据库迁移分别在 `functions/`、`db/`。

## 来源与许可

本版基于 [WanGuHengJuan](https://github.com/Desperate-1/WanGuHengJuan) 的 `5483337` 及团队后续工作区更新整理。原项目贡献记录见 [上游提交历史](https://github.com/Desperate-1/WanGuHengJuan/commits/54833370b7c8dc2905eb17584a213bfc6bcff52d)，其中包括 BlueThroat1 的实现。

团队原创程序代码采用 [MIT 许可证](LICENSE)。文物模型、画作贴图、插画及第三方组件的使用范围见 [素材与第三方说明](THIRD_PARTY.md)。
