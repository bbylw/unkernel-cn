<h1 align="center"><img alt="unkernel" src="assets/logo-wordmark.svg" width="400"></h1>

**一个真实的 Linux 内核，编译为 WebAssembly。它启动到 shell 不到一秒。**

<p align="center">
  <a href="https://unkernel.dev/"><b>立即体验</b></a> ·
  <a href="#-performance">性能</a> ·
  <a href="#-a-real-kernel">特性</a> ·
  <a href="#-run-it-from-the-terminal">CLI</a> ·
  <a href="#-how-it-works">工作原理</a> ·
  <a href="#-benchmarks">基准测试</a> ·
  <a href="#-use-it-from-javascript">JavaScript SDK</a>
</p>

unkernel 是 Linux 7.x，构建为单个 wasm 模块，并带有真实的 MMU。内核（系统调用、调度器、内存管理、ext4、TCP/IP）是编译后的代码，不是模拟出来的，因此程序能得到 Linux 自身的行为，连边界情况也一致。只有用户程序被模拟：未经修改的 aarch64（arm64）Linux 二进制，所以 Alpine 和 Debian 软件包可以直接运行。

[打开一个页面](#-try-it-in-the-browser)，你就得到一台 Linux 机器：shell、包管理器、持久磁盘、互联网访问，以及带声音的屏幕。它完全运行在你的设备上，无需安装、无需服务器，而且每一层都开源。[工作原理](#-how-it-works)解释了这套设计。

<p align="center">
  <img alt="Linux 程序运行在 kwemu 上；kwemu 是链接进 Linux 内核的 aarch64 CPU，二者一起构建为 unkernel.wasm，再与 JavaScript SDK 通信" src="assets/architecture.svg" width="760">
</p>

<a id="-performance" name="-performance"></a>

## ⚡ 性能

让系统感觉缓慢的许多环节都在内核里：启动进程、系统调用、缺页、文件与网络 I/O。在 unkernel 中，这条路径以 wasm 的速度运行。

- **启动**：内核启动约 70 ms 后到达 `/init`，`node` 启动 0.3 s 后出现 Alpine 提示符。页面下载约 10 MB，Alpine 在 48 MiB 客户机内存中启动。
- **系统调用接近原生开销**：`getppid` 约 170 ns（原生 110 ns，qemu-system 下 1.7 µs），64 字节的 `read` 约 170 ns（原生 160 ns）。
- **fork 达到原生速度**：fork + exit + wait 约 60 µs，原生约 70 µs，qemu-system 下 1.2 ms。
- **用户代码 JIT**：热点 aarch64 代码，包括 OpenSSL 使用的 AES、PMULL 与 SHA 指令，在运行时编译为 wasm。启用后，shell 循环与 `sort` 的速度分别是仅用解释器时的 1.6 倍与 2.3 倍，客户机中的 OpenSSL AES-128-GCM 约 100 MB/s，SHA-256 约 160 MB/s。

系统调用与 fork 数据测于 2026-11-14（当时使用项目起步时的 riscv64 用户空间，经过内核的路径相同），JIT 数据测于 2026-11-18。CPU 密集型程序仍明显落后原生：在主索引上执行 `apk search` 约 0.8 秒，`apk add python3` 约 3.4 秒。[基准测试](#-benchmarks)有完整数据。

<a id="-a-real-kernel" name="-a-real-kernel"></a>

## 🐧 一个真实的 Linux 内核

程序依赖的一切，从 `/proc` 与 `epoll` 到 cgroups 与 overlayfs，行为都与服务器上一致，因为它运行的是同一份代码。

- **真实 MMU**（`arch/wasm`，Sv48 页表）：`fork`、`mmap`、写时复制、共享内存、线程与信号的行为与硬件上一致。这不是把程序限制在 `vfork` 的 NOMMU 移植。
- **Linux 自己的文件系统**：ext4、overlayfs、tmpfs、loop 设备、FUSE，以及 9p——它[挂载](#mount-host-files)你的程序在宿主侧提供的文件系统。根文件系统是 overlay：只读发行版镜像叠在你的改动之下，改动写入持久 ext4 磁盘，所以一切改动都能在重新加载后保留；安全模式可以救回被弄坏的系统。
- **Linux 自己的 TCP/IP 协议栈**，带 DHCP 与 DNS，通过宿主的 socket 或 Wisp 代理访问互联网（[添加网络](#add-a-network)）。
- **cgroups、命名空间、userfaultfd、fanotify 与 TUN**：足以让 systemd 把 Ubuntu 26.10 启动到 `multi-user.target`。
- **设备**：一个[帧缓冲（`/dev/fb0`）、evdev 键盘、鼠标与触摸、通过 ALSA 与 `/dev/dsp` 的声音](#display-input-and-sound)，[AF_VSOCK](#talk-over-vsock)，以及[与宿主共享的内存](#share-memory)。
- **aarch64 用户空间**：ARMv8.0-A，带 FP 与 AdvSIMD，以及 AES、PMULL、SHA1、SHA2、SHA512、SHA3、CRC32 与 LSE 原子扩展，所以发行版二进制和 OpenSSL 的硬件 AES、GHASH 与 SHA 路径无需修改即可运行。aarch64 是各发行版的一等移植目标，因此它们完整、当前的软件包档案都可使用。

[已知限制](#-known-limits)列出了仍然缺少的部分。

## 🧰 你可以用它做什么

- **[随身携带 Linux shell](#-try-it-in-the-browser)。** Alpine Linux 3.24 可运行在 Chrome、Edge、Firefox 与 Safari 中，包括手机。用 `apk add` 从 Alpine 的常规镜像安装任何东西。输入一个未安装的命令，例如 `htop`，系统会自动为你安装对应的包。apk 初始只启用 `main` 仓库，因为这样快约 4 倍；第一次有命令需要它时再加入 `community`。
- **运行真实的运行时与工具**：Node 与 npm、Python、OpenSSL、curl 和 `wget`，直接来自发行版。Debian 13 与 Alpine 一样启动（`--distro debian`），使用 apt。
- **[编写图形与声音程序](#display-input-and-sound)**：面向 `/dev/fb0`、evdev 与 ALSA。可以试试 `glimmer`，一个带声音的小游戏。
- **[把 Linux 嵌入你的应用](#-use-it-from-javascript)**：使用零依赖的 TypeScript SDK，发布为 [`unkernel`](https://www.npmjs.com/package/unkernel)。同一个内核文件可运行在 Node 和所有受支持的浏览器中，也可以选择[在 Worker 中运行](#run-it-in-a-worker)。[磁盘](#add-disks)可以是本地 ext4 镜像、通过 range 请求获取的 http(s) 镜像，或 IndexedDB 中的持久磁盘。SDK 采用 MIT 许可，背后没有闭源引擎，也没有许可证密钥，因此你可以把它放进产品，托管在任何地方。
- **与客户机通信**：通过[终端会话](#run-programs)（各自带 pty 与 shell）、挂载进客户机的[宿主目录与内存文件系统](#mount-host-files)、[vsock 字节流](#talk-over-vsock)以及[零拷贝共享内存](#share-memory)，中间不经过网络。
- **脚本与测试**：[CLI](#-run-it-from-the-terminal) 按时间表输入、在超时后停止，并用退出码报告客户机如何结束。

<a id="-try-it-in-the-browser" name="-try-it-in-the-browser"></a>

## 🌐 在浏览器里试试

打开 **[unkernel.dev](https://unkernel.dev/)**。下载约 10 MB 后会出现桌面，Terminal 窗口里有一个 shell。你的改动保存在浏览器中。Dock 用来打开应用（Mac 上按 ⌘K，其他平台按 Ctrl-Shift-O）；Settings 里有选项以及磁盘的导出或重置，System 提供诊断信息。Ctrl-A n（Mac 上 ⌘J n）或 Terminal 窗口标签页上的 `+` 会打开另一个终端，各自带 shell，最多 9 个；Ctrl-A（⌘J）加数字切换，Ctrl-A ? 列出所有快捷键。默认壁纸是来自 [Lorem Picsum](https://picsum.photos/) 的随机照片，所以每次加载页面都会从 picsum.photos 取一张；使用内置壁纸或预设（Settings > Desktop）即可停止。

页面接受几个 URL 参数：

| 参数 | 作用 |
| --- | --- |
| `?mem=512` | 客户机内存，单位 MiB |
| `?append=...` | 额外的内核命令行 |
| `?net=0` | 无网络启动 |
| `?wisp=wss://...` | 使用你自己的 [Wisp](https://github.com/MercuryWorkshop/wisp-protocol) 代理 |
| `?jit=0` | 仅使用解释器 |
| `?data=0` | 不使用持久磁盘，每次都得到全新系统 |
| `?worker=0` | 让内核运行在页面线程上（默认：在页面已跨源隔离时运行于 Web Worker 中） |
| `?cpus=2` | 在该数量的 CPU 上启动，每个 CPU 位于一个 Web Worker 中（默认：设备线程数的一半，桌面最多 4 个，Firefox 与手机最多 2 个；页面需使用 SMP 内核并已跨源隔离；`?cpus=1`：一个 CPU） |
| `?gl=0` | 关闭客户机 GL（Debian 上默认开启：客户机的 Mesa 通过浏览器的 WebGL2 渲染，见下文） |

在 Debian 上，客户机会获得一块 GPU（`/dev/dri`，Settings，Guest GL）：Mesa 的 virgl 驱动通过浏览器的 WebGL2 绘制。背后的渲染器只在客户机程序第一次使用 GL 时下载；System > Environment 中的 Guest GL 一行会显示 GPU 名称（SwiftShader 之类的软件渲染器会被标记）。Mesa 安装在客户机内，不随包发布：

```sh
sudo apt-get install -y mesa-utils libegl-mesa0 libgles2 kmscube
eglinfo -B -p gbm                 # OpenGL ES 渲染器：virgl（<你的 GPU>）
kmscube                           # 在显示画面上运行（按 Enter 结束）
sudo apt-get install -y xvfb xauth glmark2-es2-x11
xvfb-run -a -s "-screen 0 640x480x24" glmark2-es2   # 帧率
```

Wayland 应用会作为页面上的窗口显示：`wland foot`（或启动器中的 foot 磁贴）在客户机中启动 wland 的中继，并让应用对着它运行；[wland](https://github.com/pithings/wland) 的合成器运行在页面中，直接从客户机内存读取应用的像素。每个应用窗口都是页面桌面的一个窗口；Ctrl-A w（Mac 上 ⌘J w）在它们与其他窗口之间切换。

```sh
sudo apt-get install -y foot fonts-dejavu-core
wland foot
```

浏览器无法打开原始 TCP socket，所以页面通过 Wisp 代理访问互联网，除非 `?wisp=` 指定了另一个。客户机的 TCP 连接经过它，代理能看到这些连接的地址以及线路上传输的字节（HTTPS 流对它是不透明的，明文流则不是）。默认代理只接受已知来源，所以如果你把页面托管在别处，请用 `KW_WISP=wss://your-proxy/` 构建它（多个地址用逗号分隔；`/wisp/` 这样的路径表示页面自身来源），或让 `?wisp=` 指向你自己的代理。

| 浏览器 | 状态 |
| --- | --- |
| Chrome / Edge 137+（桌面与 Android） | ✅ 可用 |
| Firefox 153+ | ✅ 可用 |
| macOS 上的 Safari 27+，iOS/iPadOS 27 上的任何浏览器 | ✅ 可用 |
| 任何不支持 [JSPI](#-how-it-works) 的浏览器 | 页面会告诉你缺少什么 |

<a id="-run-it-from-the-terminal" name="-run-it-from-the-terminal"></a>

## 💻 从终端运行

```sh
npx unkernel
```

这会启动 Alpine，网络通过宿主的 socket。按 **Ctrl-]** 退出。包内包含内核和一个很小的基础系统；首次运行会从与你版本对应的 GitHub Release 下载 Alpine 镜像（约 4 MB），并保存在 `~/.cache/unkernel`。

```sh
npx unkernel --distro debian                 # 改用 Debian 13（约 57 MB，只下载一次）
npx unkernel --distro none                   # 不带发行版：基础 shell（busybox）
npx unkernel --data my-data.img              # 改动持久化到 /data 磁盘，首次使用时创建
npx unkernel --display --sound               # 帧缓冲与声卡
npx unkernel --mem 1024 --no-net             # 更大内存，无网络
npx unkernel --mount .:/work                 # 把当前目录挂到客户机的 /work（:ro 为只读）
npx unkernel --forward 8000:80               # 把宿主 127.0.0.1:8000 转发到客户机 80 端口
npx unkernel --timeout 60 --input '{8}uname -a\n{2}poweroff\n'   # 脚本化：等待、输入、等待、输入
npx unkernel --help                          # 其余选项
```

不传 `--data` 时，对根文件系统的改动保存在内存中，退出即丢失；传入后，每个发行版把自己的改动保存在 `/data/distros/<name>/`。`--distro` 也接受镜像文件或 http(s) URL，`UNKERNEL_CACHE_DIR` 可以移动下载缓存。

退出码：0 关机，1 halt 或启动失败，2 重启，124 超时，253 内核 panic，254 wasm trap，255 致命错误。CLI 构建在 [JavaScript SDK](#-use-it-from-javascript) 之上：`--mount` 使用它的[宿主挂载](#mount-host-files)，`--forward` 使用它的 [`vm.connect()`](#talk-over-vsock)。

<a id="-how-it-works" name="-how-it-works"></a>

## 🔍 工作原理

大多数“浏览器里的 Linux”项目采用三种方法之一：

- **模拟整台 PC**，包括内核。这很忠实，但缓慢，因为每次系统调用和缺页都要经过模拟硬件。
- **模拟 CPU 并重新实现系统调用。** 程序运行在模拟 CPU 上（通常带 JIT），由运行时响应它们的系统调用，完全没有 Linux 内核。这很快，但只覆盖运行时实现的那部分 Linux。
- **把程序编译成 wasm**，让它们运行在没有 MMU 的内核上，或运行在提供 POSIX 调用的运行时上。这很快，但原生程序必须重新构建，`fork` 以及其他需要 MMU 的行为会失效或被近似。

unkernel 保留了三者各自最好的部分：真实的 Linux 内核，以原生 wasm 速度运行，下面跑着未修改的二进制，并使用真实 MMU。

| 方案 | 内核 | 用户空间 | MMU |
| --- | --- | --- | --- |
| 整机模拟器（v86、JSLinux、container2wasm、QEMU 的 wasm 构建） | Linux，模拟 | 未修改，模拟 | 模拟 |
| 系统调用模拟器 | 无：运行时重新实现系统调用 | 未修改，模拟 | 运行时自己的 |
| wasm 的 POSIX 运行时（Wasmer WASIX、WebContainers、BrowserPod） | 无：运行时提供系统调用 | 为 wasm 重新编译，或 JavaScript | 无 |
| 无 MMU 的 Linux（linux-wasm、tombl/linux、WasmLinux (LKL)） | Linux，原生 wasm | 为 wasm 重新编译 | 无 |
| **unkernel** | **Linux，原生 wasm** | **未修改的 aarch64，模拟** | **真实页表** |

内核直接编译为 WebAssembly。用户程序运行在 **kwemu** 上——一个用 Zig 编写、链接进内核的 aarch64 CPU。kwemu 遍历内核自己的页表，所以内存管理由真实的 Linux 代码完成。

程序发起系统调用时，kwemu 返回内核，内核按原生 wasm 处理。中间没有模拟的 trap，也没有模拟的内核态。任务切换使用 JSPI（`WebAssembly.Suspending`），因此内核获得可挂起、可恢复的真实栈。

kwemu 把客户机代码块一次性解码成紧凑的 op（没有对应 op 的走参考解释器），热点用户代码再经过第二层：一个 JIT，在运行时把这些块编译成 wasm 模块，输出与解释器逐位一致。[基准测试](#-benchmarks)展示了每一层的开销。

设备是小型半虚拟化驱动，与 JavaScript 宿主通信：[块设备](#add-disks)（kwblk）、[网络](#add-a-network)（kwnet，在 JS 中带一个用户态 TCP/IP 栈）、[显示、输入与声音](#display-input-and-sound)（kwfb、kwinput、kwsnd）、[vsock](#talk-over-vsock)（kwvsock）与[共享内存](#share-memory)（kwshm）。

<a id="-benchmarks" name="-benchmarks"></a>

### 📊 基准测试

这套设计对系统调用的帮助最大。以下数据在 Node 下测得：

<p align="center">
  <img alt="原生、qemu-user、qemu-system 与 unkernel 下每次操作的耗时：getppid 110、320、1662、172 ns；从 /dev/zero 读取 64 B 161、481、2247、172 ns；管道写入 + 读取 417、1032、7256、482 ns；fork + exit + wait 73、537、1178、57 µs" src="assets/performance.svg" width="760">
</p>

在这项测试中（2026-11-14），fork 比原生更快。纯计算更慢。kwemu 的解码 op 解释器在 Node 下以约每秒 2.5 亿到 3 亿条客户机指令运行整数代码（2026-11-17），JIT 让真实的 Alpine 工作负载比它快 1.6 到 2.3 倍（2026-11-18：ash 循环 2.5 s 对 4.0 s，`seq 100000 | sort -r` 3.1 s 对 7.1 s，`seq 250000 | gzip | gunzip` 3.5 s 对 6.5 s），但仍明显落后原生。

<a id="-known-limits" name="-known-limits"></a>

### 🚧 已知限制

- SDK 与 CLI 默认启动一个 CPU；页面在条件允许时会启动多个（`?cpus=`）。多 CPU（SMP）快照，以及页面上挂起的会话，只能在相同数量的 CPU 上恢复。
- 不支持 IPv6；除网关外不支持 ICMP；页面上除 DHCP 与 DNS 外不支持 UDP（其 Wisp 服务器不承载 UDP）；不支持入站网络连接（[`vm.connect()`、`vm.fetch()`](#talk-over-vsock) 与 `--forward` 改经 vsock 访问客户机服务器）。
- 通过 `wispBackend()` 时，客户机的半关闭（`shutdown(SHUT_WR)`）不会传到服务器，因此等待服务器看到文件结尾再应答的客户端会卡住（例如对这样的服务器执行 `echo hi | nc HOST PORT`，或使用没有 Content-Length 的 HTTP/1.0 响应体）。域名解析为 198.18.0.0/15 中的占位地址：每个域名都能解析，错误域名在 connect 时失败，每个域名对应一个地址。传入 `lookup` 可获得真实结果，或使用你自己的后端（[添加网络](#add-a-network)）。
- 没有硬件断点或观察点：`gdb` 的观察点是软件观察点，会单步执行程序。
- 只运行几次的代码（大型程序的启动，例如 `npm` 的启动）留在解释器上；即使进入编译代码，FP 与 AdvSIMD 浮点仍走解释器。宿主引擎不支持 wasm SIMD 时，OpenSSL 的 AES 与 SHA 路径也走解释器。
- 内核中的 wasm trap 会结束会话。

<a id="-use-it-from-javascript" name="-use-it-from-javascript"></a>

## 🧩 在 JavaScript 中使用

```sh
npm install unkernel
```

```js
import { createKernel, fetchDistro } from "unkernel";

const vm = await createKernel({ distro: await fetchDistro("alpine") });   // Alpine，无网络
vm.onOutput((bytes) => process.stdout.write(bytes));
vm.write("uname -a; poweroff\n");

const { code, kind } = await vm.exited;          // 0, "halt"
```

导入 `unkernel` 会自动选择 Node 或浏览器入口，`unkernel/node` 或 `unkernel/web` 可以显式指定其中一个。内核随包发布（`unkernel/unkernel.wasm`），从入口模块旁边加载，并在下载的同时流式编译。它自带一个小型基础系统：把发行版镜像以只读方式挂载到 overlay 根文件系统下，并运行该镜像的 init；`createKernel()` 不传 `distro` 时启动基础 shell（busybox 与 unkernel 的工具），无需下载。

发行版镜像不在包内。在 Node 上，`fetchDistro("alpine")`（或 `"debian"`）会从与包版本对应的 GitHub Release 下载一次镜像，用该 Release 的 `distros.json` 校验它（大小与 SHA-256），存放到 `~/.cache/unkernel`（`UNKERNEL_CACHE_DIR`），并返回路径；SDK 的其他部分不会下载任何东西。在浏览器中自行托管镜像（它会通过 range 请求被惰性读取），然后传入 URL：

```js
const vm = await createKernel({ distro: "/distros/alpine.erofs" });
```

对根文件系统的改动保存在内存中，除非挂载了持久数据盘（标签为 `kwdata`）：此时每个发行版会把它们保存在该磁盘的 `/data/distros/<name>/` 目录里。

<a id="add-a-network" name="add-a-network"></a>

### 添加网络

```js
import { createKernel, directBackend, wispBackend } from "unkernel";

await createKernel({ net: directBackend() });                       // Node：宿主 socket
await createKernel({ net: wispBackend("wss://wisp.example/") });    // 任意环境：你的 Wisp 代理
```

除非传入 `net`，否则网络关闭。任何带有 `connect` 与 `lookup` 方法的对象都可以承载客户机的 TCP 与 DNS（若还有 `udp` 方法，则也承载 UDP），所以你可以自己写后端。Wisp 不承载 DNS，也不支持半关闭（见[已知限制](#-known-limits)）；`wispBackend(servers, { lookup })` 接受你自己的解析器，例如 DNS over HTTPS，以获得真实地址。

<a id="add-disks" name="add-disks"></a>

### 添加磁盘

```js
import { createImageFromKwsparse, createKernel, bundledBoot, openDisk } from "unkernel/node";

const vm = await createKernel({
  distro,
  disks: [await openDisk("data.img")],           // 数据盘，或任何 ext4 镜像或 https:// URL
});
```

`createImageFromKwsparse(file, template)` 用内核携带的模板（`bundledBoot(module).datadisk`）创建一个新的数据盘。在浏览器中，`openHttpDisk(url)` 把你的写入保存在 IndexedDB 中，`openDataDisk()` 提供[页面](#-try-it-in-the-browser)所使用的持久数据盘。任何实现 `BlockDevice` 的对象也可以使用，你自己的磁盘还可以作为根：`cmdline: "console=hvc0 root=/dev/wda rw"`，并设置 `initrd: null`。

### 控制台与生命周期

```js
// vm.output：一个 ReadableStream，包含启动以来的全部输出，之后是实时输出
vm.output.pipeTo(new WritableStream({ write: (b) => process.stdout.write(b) }));
vm.write("ls /\n");                              // 或者写入 vm.input，一个 WritableStream
vm.resize(120, 40);                              // 前台程序会收到 SIGWINCH

await vm.sync();                                 // 刷新客户机的磁盘
console.log(vm.stats());                         // 内存、磁盘、网络与 JIT 计数器
const { code, reason, kind } = await vm.exited;  // stop() 会立即让它停住
```

<a id="run-programs" name="run-programs"></a>

### 运行程序

```js
const { stdout, exitCode } = await vm.exec("uname", ["-a"]);
const { stdout: sum } = await vm.exec("sha256sum", [], { input: "hello" });
```

`exec()` 在管道上运行程序，返回（resolve）`{ stdout, stderr, exitCode, signal }`，退出码非零时也一样。传 `encoding: "buffer"` 可获得字节；`cwd` 或 `env` 的用法与 `child_process` 相同。在发行版镜像上，程序以用户 `user`（uid 1000，位于 `/home/user`）运行，该用户无需密码即可使用 `sudo`；传 `user: "root"`（或其他名称或 uid）可以以其他用户运行。基础 shell 是 root 的。

```js
const sh = await vm.spawn();                     // 在独立 pty 上的登录 shell
sh.output.pipeTo(new WritableStream({ write: (b) => process.stdout.write(b) }));
await sh.write("cat /etc/alpine-release; exit\n");
console.log(await sh.ended);                     // { type: "exit", code: 0 }
```

`spawn(file, args, { cols, rows })` 在 pty 上运行程序，接口形状与 zigpty / node-pty 一致，提供 `resize()`、`kill(signal)` 与 `close()`（挂断）。想开多少就开多少。要持续读取 `output`：没人读取时，客户机程序会等待。

```js
const gz = await vm.spawn("gzip", ["-c"], { pty: false });
gz.stderr.cancel();                              // 读取两个输出，或取消其中一个
const zipped = new Response(gz.stdout).bytes();
await new Response("hello\n").body.pipeTo(gz.stdin);   // 然后 EOF
console.log((await zipped).length);
```

`pty: false` 时，程序得到管道：`stdin`、`stdout` 与 `stderr` 三个 Web Streams，逐字节传输。

<a id="mount-host-files" name="mount-host-files"></a>

### 挂载宿主文件

```js
import { createKernel, MemoryFs, nodeFs } from "unkernel";

const mem = new MemoryFs();
mem.onChange((c) => console.log(c.type, c.path));   // 客户机改动了什么

const vm = await createKernel({
  mounts: {
    "/mnt/host": { "hello.txt": "hi", dir: { "a.bin": bytes }, "now.txt": () => Date() },
    "/mnt/mem": mem,
  },
});
await vm.exec("cp", ["/etc/os-release", "/mnt/mem/"]);
console.log(mem.readText("/os-release"));

const work = await vm.mount("/work", nodeFs("."), { readOnly: true });   // 仅 Node
await work.unmount();
```

文件系统可以是一个普通对象树（函数表示计算文件，每次打开时求值一次）、一个可从宿主读写的 `MemoryFs`、`nodeFs(dir)`，或你自己的 `Fs`：按路径实现 `getattr`、`readdir` 与 `open`，同步或异步，再加上你想要的变更方法。挂载通过 vsock 上的 9p 提供。客户机的每次写入都会即时到达宿主，宿主的改动会在一秒内出现在客户机中。

<a id="talk-over-vsock" name="talk-over-vsock"></a>

### 通过 vsock 通信

```js
const listener = vm.vsock.listen(5000);          // 客户机程序连接到 CID 2、端口 5000
vm.write("echo hello | kwbox vsock connect 5000\n");
const conn = await listener.accept();
console.log(await new Response(conn.readable).text());   // "hello\n"
conn.close();

const c = await vm.vsock.connect(6000);          // 一个监听 6000 端口的客户机程序
await c.writable.getWriter().write("ping");
```

这些是带真实流量控制的字节流，中间不经过网络。除非传入 `vsock: false`，否则 vsock 默认开启。

```js
const sock = await vm.connect(8000);             // 通过 TCP 访问客户机的 127.0.0.1:8000
await new Response("hello\n").body.pipeTo(sock.writable);   // 然后 EOF（半关闭）
console.log(await new Response(sock.readable).text());
```

`vm.connect(port)` 通过客户机的 kwtty、经 vsock 访问客户机回环地址上的 TCP 服务器，因此不需要网络。客户机连上之后它才 resolve（若无人监听则抛出 `PtyError` `ECONNREFUSED`），返回的对象带有 `readable` 与 `writable` 两个字节流（含半关闭）、`close()` 和 `closed`。[CLI](#-run-it-from-the-terminal) 的 `--forward HOSTPORT:GUESTPORT` 使用它。

`vm.fetch(url, init)` 向客户机中的服务器发送 HTTP/1.1 请求，并返回一个 body 流式传输的 `Response`。它总是连接客户机 127.0.0.1 上 URL 的端口；主机名只进入 `Host` 头，所以 `vm.fetch("http://localhost:8000/")` 会访问监听 8000 端口的开发服务器。`fetchOver(connect, url, init)` 是同一客户端，可运行在任何字节流上。

<a id="share-memory" name="share-memory"></a>

### 共享内存

```js
const vm = await createKernel({ shm: true });
await vm.exec("sh", ["-c", "printf result > /dev/shm/output"]);

const output = await vm.shm.open("output");      // 客户机程序生成的文件
const data = await output.read();
const views = output.views();                    // 零拷贝，直到内核再次运行

const input = await vm.shm.create("input", 1 << 20);   // 客户机中的 /dev/shm/input
await input.write(0, bytes);
```

`/dev/shm` 在客户机的 init 挂载它之后才存在，所以在 `create()` 之前要等待客户机（`exec()` 会等待它）。`openId(id)` 打开客户机程序通过 `/dev/kwshm` 导出的 memfd。`views()` 与 `readSync()` 只在 `vm.shm.inPlace` 为 true 时工作：内联模式，以及带多个 CPU 和共享内存的 Worker 模式（跨源隔离的页面、Node）；其他情况下 `read()` 会跨到内核的 Worker。

<a id="display-input-and-sound" name="display-input-and-sound"></a>

### 显示、输入与声音

```js
import { createKernel, domCodeToLinux, pcmToFloat32 } from "unkernel";

const vm = await createKernel({
  display: { width: 800, height: 600 },          // 客户机获得 /dev/fb0
  onDisplay: (mode) => console.log(mode),        // 程序打开它（传入模式）或关闭它（null）
  sound: { onChunk: ({ data, format }) => play(pcmToFloat32(data, format)) },
});

const frame = vm.frame();                        // RGBA；没有绘制时为 null
if (frame) ctx.putImageData(new ImageData(frame.data, frame.width, frame.height), 0, 0);

addEventListener("keydown", (e) => {
  const key = domCodeToLinux(e.code);
  if (key && vm.evdev.keyboardOpen) vm.evdev.key(key, true);
});
```

`evdev` 还有用于鼠标或数位板的 `button()`、`move()`、`moveTo()` 与 `wheel()`。`onInput` 会告诉你程序何时打开键盘与鼠标；在此之前，请把按键发送到控制台。`readFrame()` 等待一个新帧。

在浏览器中，`createAudioOut()` 使用 Web Audio 播放客户机的声音：

```js
import { createAudioOut, createKernel } from "unkernel/web";

button.hidden = true;
const audio = createAudioOut({
  onChange: (state) => { button.hidden = state !== "waiting"; },  // “点击播放”
});
const vm = await createKernel({ sound: audio });
button.onclick = () => audio.resume();           // 或页面上任何其他点击或按键
```

浏览器只有在页面上发生点击、触摸或按键后才开始播放声音。在此之前，客户机播放内容最近的 `holdSeconds`（10 秒）会被保留：到那时已经结束的片段会完整播放，流则从当前位置接入。`audio.muted = true` 会静音。一个 sink 一次服务一个内核，并且比内核存活更久：把它传给下一个内核，或 `close()` 它。

### 客户机中的 GL（浏览器）

```js
const vm = await createKernel({ distro: "/distros/debian.erofs", gl: true });
await vm.gl.ready;                               // 客户机已链接；渲染器在第一次使用 GL 时加载
await vm.exec("sudo", ["apt-get", "install", "-y", "mesa-utils", "libegl-mesa0", "libgles2"]);
const r = await vm.exec("sh", ["-c", "GALLIUM_DRIVER=virpipe LIBGL_ALWAYS_SOFTWARE=1 eglinfo -B -p surfaceless"]);
```

客户机的 Mesa（Debian；它的 `virpipe` 驱动）通过编译为 wasm 的 virglrenderer 渲染（`virgl.wasm`，仅在传入 `gl` 时获取，且只在客户机第一次使用 GL 时获取；`vm.gl.status` 会告诉你状态，`vm.gl.load()` 启动它，`gl: { eager: true }` 会在启动前加载，以便失败尽早暴露），使用页面的一个 WebGL2 上下文，并通过回读取回帧：GL 2.1 与 GLES 3.0，支持 surfaceless 或 Xvfb 下运行。Node 没有 WebGL，所以那里 `gl` 会被忽略并打印一行日志。

同时传入 `gpu: true`（并且内核带 kwvirtio）时，客户机会得到一块 virtio-gpu 设备，3D 走同一个渲染器：原版 Mesa 会找到 `/dev/dri/renderD128` 与 `card0`（驱动 `virtio_gpu`），在无需设置任何变量的情况下通过它渲染；KMS 客户端（kmscube、`glmark2-es2-drm`、Wayland 合成器）的帧来自渲染器的纹理：

```js
const vm = await createKernel({ distro, gl: true, gpu: true, display: { width: 1280, height: 720 } });
// 每个动画帧：scanout 的最新帧，无需回读（null：上面没有 GL 客户端）
if (vm.gl.gpu.drawFrame(ctx) === null) { /* 像上面那样显示 vm.frame() */ }
// 窗口大小改变：热插拔一个新的首选模式，KMS 客户端可以接受
vm.updateDisplaySize({ width: 1600, height: 900 });
```

### 客户机中的 Vulkan（支持 WebGPU 的浏览器）

```js
const vm = await createKernel({ distro: "/distros/debian.erofs", vk: true });
await vm.exec("sudo", ["apt-get", "install", "-y", "libvulkan1", "vulkan-tools"]);
const r = await vm.exec("vulkaninfo", ["--summary"]);   // deviceName = kwvk（WebGPU）
```

基础系统带有一个 Vulkan 驱动（一个 Vulkan loader 自己能找到的 ICD），它把客户机的 Vulkan 调用发送到页面 WebGPU 设备上的渲染器；SPIR-V 着色器通过 `kwvk-naga.wasm` 转成 WGSL。在客户机运行第一个 Vulkan 程序之前，什么都不会加载（`vm.vk.status`）。Vulkan 1.2，支持 Wayland、X11 与无头呈现（帧通过回读取回）；vkcube、vkmark、SDL 的 GPU API 与 GTK 4 的 Vulkan 渲染器都能在它上面运行。Node 没有 WebGPU，所以那里 `vk` 会被忽略并打印一行日志。[vk/PROTOCOL.md](https://github.com/pithings/unkernel/blob/main/vk/PROTOCOL.md) 有设计说明。

<a id="run-it-in-a-worker" name="run-it-in-a-worker"></a>

### 在 Worker 中运行

```js
const vm = await createKernel({
  worker: true,
  distro,                                        // 一个路径或 URL
  net: { kind: "net", backend: { kind: "direct" } },
  disks: [{ kind: "file", path: "data.img" }],
});
```

内核运行在 Worker 线程或 Web Worker 中，API 相同。磁盘与网络以 spec 形式传入，由 Worker 构建：Node 上是 `{ kind: "file", path }`，浏览器中是 `{ kind: "http", url }` 与 `{ kind: "data", template: "bundled" }`。输入与帧在可用时通过共享内存传输（`vm.transport` 会说明）。这个模式是实验性的。

启用 SMP 的内核（带 SMP 补丁的 bundle）通过 `cpus: 4` 在多个 CPU 上启动，每个 CPU 位于自己的线程中，共享同一块内存。在浏览器中，这需要跨源隔离的页面与 `worker: true`，因为一个 CPU 在等待另一个 CPU 时会阻塞，而页面的主线程不能这样；`webCpuBlocker()` 会说明原因，`vm.stats().cpus` 会告诉你内核获得了几个 CPU。

在服务器上，`worker: true` 可以让事件循环保持空闲，且不损失速度；`cpus: 4` 能获得更多 CPU 的大部分收益（并行工作约 3 倍；8 或 16 个收益很小，而且每个 CPU 都会增加启动时间并占用 9 MiB 客户机内存）。`node test/profile.ts` 测量你的宿主，页面的 `/profile.html` 测量浏览器。

### 启动选项与辅助函数

```js
import { checkSupport, ConsoleRouter, createKernel } from "unkernel";

const support = await checkSupport();            // 启动前检查 JSPI 等
if (!support.ok) throw new Error(support.problems.join("\n"));

const vm = await createKernel({
  kernel: "./my-kernel.wasm",                    // URL、字节、Response 或 WebAssembly.Module
  initrd: "./initramfs.cpio.gz",                 // null：没有
  cmdline: "console=hvc0 rdinit=/init",
  memoryMiB: 1024,
  jit: false,                                    // 仅解释器
  onProgress: (p) => console.log(p.stage),
});

const router = new ConsoleRouter({               // 内核日志行与程序输出分开
  onKernelLine: (line, { important }) => important && console.warn(line),
  onUserOutput: (text) => process.stdout.write(text),
});
vm.onOutput((bytes) => router.write(bytes));
```

SDK 在内核的[已知限制](#-known-limits)之上还有一些限制。除了终端会话之外没有客户机 agent，所以你要通过终端或它的控制台驱动客户机，或者用你自己的程序经 vsock 访问。`stop()` 不会干净地关闭客户机，所以优先使用 `poweroff`。每个线程只能运行一个内核。类型以 `.d.mts` 发布，并使用 DOM 的 `WebAssembly` 类型，所以仅 Node 的 TypeScript 项目需要 `"lib": ["dom"]` 或 `skipLibCheck`。

## 🛠️ 从源码构建

你需要 Linux（x86-64 或 arm64）、Zig 0.16、Node 24、clang 21+（带 wasm target），以及常用的构建工具。`./setup.sh --check` 会列出缺少的依赖。首次构建约 12 分钟，大部分时间花在打过补丁的 `wasm-ld` 上，并使用 5 GiB 磁盘。

```sh
./setup.sh              # 检查，然后构建全部内容
node js/cli.ts          # 启动你自己的构建（Alpine 来自 vendor/build/distro/）
pnpm install && pnpm dev   # 网页在 http://localhost:8080
zig build test          # 模拟器测试
```

构建会生成内核包 `vendor/build/bundle/unkernel.wasm`，以及发行版镜像 `vendor/build/distro/{alpine,debian}.erofs` 和它们的索引 `distros.json`；源码检出会使用这些产物，永远不会下载它们。[guest/README.md](https://github.com/pithings/unkernel/blob/main/guest/README.md) 描述了基础系统以及如何添加发行版。

[kernel/README.md](https://github.com/pithings/unkernel/blob/main/kernel/README.md) 说明了内核目录及其构建步骤。[AGENTS.md](https://github.com/pithings/unkernel/blob/main/AGENTS.md) 与 [.agents/](https://github.com/pithings/unkernel/tree/main/.agents/) 保存贡献者笔记：内核、它的设备与客户机镜像、不变量、工作流、需要运行哪些测试，以及[路线图](https://github.com/pithings/unkernel/blob/main/.agents/status.md)。

## 🙏 致谢

由 [Pooya Parsa](https://x.com/_pi0_)（[pi0](https://github.com/pi0)）用 ♥ 制作，[▲ Vercel](https://vercel.com/open-source-program) 赞助。

感谢：

- [Kernarium](https://github.com/imxieyi/Kernarium)，感谢它的想法：一个原生内核，用户空间在软件 MMU 之后被模拟。
- [linux-wasm](https://github.com/joelseverin/linux-wasm)（作者 Joel Severin），感谢本内核所源自的 `arch/wasm` 移植、wasm-ld 链接器脚本补丁，以及 Kbuild 工具链包装器。
- [iSH](https://github.com/ish-app/ish) 与 [v86](https://github.com/copy/v86)，感谢它们展示了如何构建快速用户态模拟器与 wasm JIT。
- [virglrenderer](https://gitlab.freedesktop.org/virgl/virglrenderer) 与 [Mesa](https://mesa3d.org/)，感谢客户机 GL：客户机中 Mesa 的 virgl 驱动，以及用 [Emscripten](https://emscripten.org/) 编译为 wasm 的 virglrenderer，在页面中的 WebGL2 上渲染。
- [Alpine Linux](https://alpinelinux.org/) 与 [Debian](https://www.debian.org/)，即它所启动的发行版；这些镜像使用 [erofs-utils](https://git.kernel.org/pub/scm/linux/kernel/git/xiang/erofs-utils.git)、[LZ4](https://github.com/lz4/lz4) 与 [Zstandard](https://github.com/facebook/zstd) 打包。
- [wland](https://github.com/pithings/wland)，感谢把客户机窗口带到页面上的 Wayland 合成器；以及页面所用的终端 [wterm](https://wterm.dev/)。
- [Zig](https://ziglang.org/)、[LLVM](https://llvm.org/) 与 [Binaryen](https://github.com/WebAssembly/binaryen)，感谢它们构建了它；[React](https://react.dev/)、[Tailwind CSS](https://tailwindcss.com/)、[Vite](https://vite.dev/)、[Nitro](https://nitro.build/) 与 [Geist](https://vercel.com/font) 字体，感谢它们制作了页面。
- [Wisp](https://github.com/MercuryWorkshop/wisp-protocol)，感谢浏览器中客户机网络背后的协议。

## 📄 许可

一切皆开源：内核补丁、模拟器及其 JIT、打过补丁的链接器、SDK 与页面。`./setup.sh` 会从源码重新构建内核文件。

除非文件另有说明，项目采用 GPL-2.0-or-later（[LICENSE](https://github.com/pithings/unkernel/blob/main/LICENSE)）。JavaScript SDK 与页面（`js/`、`web/`、SDK 测试）采用 MIT（[LICENSE-MIT](https://github.com/pithings/unkernel/blob/main/LICENSE-MIT)），所以你可以把它们嵌入任何地方。

npm 包发布一个 Linux 内核（GPL-2.0）和一个小型基础系统（Alpine 的静态 busybox，GPL-2.0，以及 unkernel 自己的工具），因此它是 `MIT AND GPL-2.0-only`。它还发布客户机 GL 渲染器（`virgl.wasm`：virglrenderer 与 Emscripten 的运行时，MIT，加上 unkernel 的胶水代码，GPL-2.0-or-later）与客户机 Vulkan 转换器（`kwvk-naga.wasm`：naga 及其 Rust 依赖，MIT 或 Apache-2.0，加上 unkernel 的胶水代码，GPL-2.0-or-later）。[THIRD-PARTY.md](https://github.com/pithings/unkernel/blob/main/THIRD-PARTY.md) 在包内以及页面的 `/licenses.md` 中列出了不属于 unkernel 的内容，并附上其许可证要求的声明。它下载的发行版镜像包含各发行版的软件包，这些包保留自己的许可证。内核源码是 Linux 7.3.4 加上 [kernel/patches/linux](https://github.com/pithings/unkernel/tree/main/kernel/patches/linux)（`arch/wasm` 基于 linux-wasm 的版本）。这些补丁与 `kernel/tools/fake-llvm` 采用 GPL-2.0-only，`kernel/patches/llvm` 中的补丁遵循 LLVM 的许可证（Apache-2.0 WITH LLVM-exception）。