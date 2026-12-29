# 佛山城市设施地图｜OpenLayers GIS Demo

面向 GIS 开发岗位的第一版实操 Demo。项目基于 OpenLayers 和原生 JavaScript，读取 GeoJSON 点位数据，完成底图加载、分类筛选、搜索、弹窗、坐标显示、图层控制和附近范围分析。

![项目总览](docs/screenshots/overview.png)

![附近范围分析](docs/screenshots/nearby-analysis.png)

> 点位坐标、地址和描述为教学演示数据，已人工近似整理，仅用于展示 GIS 功能，不作为导航、规划或权威设施台账使用。

## 已实现功能

- 加载 OpenStreetMap 栅格底图，带比例尺和版权标注。
- 使用 `GeoJSON` 读取佛山 5 个行政区的 18 个公共设施点位。
- 将 GeoJSON 的 EPSG:4326 经纬度转换为地图视图使用的 EPSG:3857。
- 按政务服务、文化地标、公园绿地、医疗机构、交通站点分类设置图标、颜色和中文标记。
- 支持名称、行政区、地址和描述关键词搜索。
- 点击地图点位或侧边栏卡片，高亮要素、飞行定位并显示属性弹窗。
- 鼠标移动时显示 EPSG:3857 转换后的 EPSG:4326 经纬度。
- 选择中心设施后，以 1 km、3 km 或 5 km 为半径执行附近范围分析。
- 缓冲区先按地理坐标生成球面范围，再转换到 Web Mercator，避免直接在墨卡托平面画圆造成的尺度误差。
- 范围分析图层与普通设施图层分离，可单独清除；筛选结果按真实球面距离排序。
- 底图加载失败时仍保留矢量点位与分析功能，并显示友好提示。
- 适配桌面端和窄屏设备。

## 验证结果

项目已在真实浏览器中验证：

| 场景 | 预期 | 实际 |
|---|---|---|
| 初始加载 | 18 个点位、默认选中佛山祖庙 | 通过 |
| 祖庙中心 3 km 范围分析 | 只显示范围内点位，生成范围圆 | 7 个，通过 |
| 搜索“顺德” | 名称、行政区、地址或描述命中 | 4 个，通过 |
| 公园绿地分类 | 显示 5 个公园 | 5 个，通过 |
| OpenStreetMap 底图 | 瓦片和版权标注正常显示 | 通过 |
| 浏览器控制台 | 修复后无页面运行错误 | 通过 |

## 技术实现要点

### 1. 地图与图层

```js
new Map({
  layers: [baseLayer, analysisLayer, facilitiesLayer],
  view: new View({
    center: fromLonLat([113.12, 22.985]),
    zoom: 10.25,
  }),
});
```

- `TileLayer + OSM`：栅格底图。
- `VectorLayer + VectorSource`：GeoJSON 设施点。
- `analysisLayer`：空间分析产生的范围面，独立管理和清除。

### 2. GeoJSON 与坐标转换

```js
const features = new GeoJSON().readFeatures(data, {
  dataProjection: 'EPSG:4326',
  featureProjection: 'EPSG:3857',
});
```

浏览器通常展示 WGS84 经纬度；OpenLayers 默认视图使用 Web Mercator 米制坐标。代码统一在数据入口完成投影转换，鼠标位置显示时再用 `toLonLat` 转回经纬度。

### 3. 样式与交互

- 使用 `Style`、`CircleStyle`、`Fill`、`Stroke` 和 `Text` 按分类绘制点位。
- 选中要素时扩大半径、增加描边宽度并提高 `zIndex`。
- 使用 `Overlay` 挂载 DOM 弹窗，业务内容和样式分离。
- `singleclick` 配合 `forEachFeatureAtPixel` 实现要素拾取。

### 4. 附近范围分析

```js
const geometry = circular([lon, lat], radiusKm * 1000, 96).transform(
  'EPSG:4326',
  'EPSG:3857',
);
```

- `circular` 在球面坐标下以米为半径生成近似圆。
- `transform` 将分析面投影到视图坐标系。
- 使用 `getDistance` 根据球面距离筛选范围内设施，并按距离升序排列。
- 使用 `view.fit(extent)` 自动缩放到范围面。

## 本地运行

环境：Node.js 20+、npm。

依赖已安装。重新安装可执行：

```powershell
npm install
```

启动：

```powershell
cd C:\Users\gongkun\Documents\Codex\2026-09-20\qi\projects\foshan-gis-map
npm run dev
```

也可以直接运行启动脚本：

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1
```

访问：

```text
http://127.0.0.1:5173
```

`npm run dev` 会先生成生产构建，再启动本地预览。若只需要构建产物：

```powershell
npm run build
```

产物位于 `dist/`，可以部署到任意静态站点服务器。

## 项目结构

```text
foshan-gis-map/
├── index.html
├── package.json
├── src/
│   ├── main.js
│   ├── style.css
│   └── data/facilities.geojson
├── docs/
│   ├── GIS_NOTES.md
│   ├── RESUME_BULLETS.md
│   └── screenshots/
└── package-lock.json
```

## 面试时可以重点讲

1. 为什么 GeoJSON 源数据和 OpenLayers 视图之间要做 EPSG:4326 与 EPSG:3857 转换。
2. 为什么把底图、设施点、空间分析范围拆成不同图层。
3. 如何通过 `forEachFeatureAtPixel` 完成要素拾取并用 `Overlay` 展示属性。
4. 为什么缓冲区先按球面生成再投影，而不能错误地只按墨卡托平面距离计算。
5. 底图瓦片与矢量点位解耦，底图加载失败时点位和空间分析仍可工作。
6. 当前数据只有 18 个点，因此使用前端内存筛选；数据量增大后可改为 PostGIS/GeoServer 空间查询、矢量切片或后端接口分页。

## 后续可继续增加

- Cesium 三维地球、GeoJSON 实体、相机飞行和地形/影像图层。
- 接入真实开放数据并记录数据来源、更新时间和坐标精度。
- 聚合图层、热力图、轨迹回放、绘制范围、导出 GeoJSON。
- 将空间筛选迁移到 PostGIS：`ST_DWithin`、`ST_Buffer`、空间索引。
- 增加自动化测试和持续部署。

