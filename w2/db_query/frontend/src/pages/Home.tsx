/** Main page with integrated database management and query interface. */

import React, { useState, useEffect } from "react";
import {
  Card,
  Spin,
  Button,
  Input,
  Space,
  Table,
  message,
  Typography,
  Tabs,
  Modal,
  Tooltip,
} from "antd";
import {
  PlayCircleOutlined,
  SearchOutlined,
  DatabaseOutlined,
  ReloadOutlined,
  ExclamationCircleOutlined,
  DownloadOutlined,
  FileExcelOutlined,
  FileTextOutlined,
  RobotOutlined,
  CodeOutlined,
  CommentOutlined,
  TableOutlined,
  EyeOutlined,
  FieldTimeOutlined,
  UnorderedListOutlined,
  ThunderboltOutlined,
  PartitionOutlined,
} from "@ant-design/icons";
import { apiClient } from "../services/api";
import { DatabaseMetadata, TableMetadata } from "../types/metadata";
import { QueryResult } from "../types/query";
import { MetadataTree } from "../components/MetadataTree";
import { SqlEditor } from "../components/SqlEditor";
import { DatabaseSidebar } from "../components/DatabaseSidebar";
import { NaturalLanguageInput } from "../components/NaturalLanguageInput";
import { exportQueryResult, ExportFormat } from "../utils/export";
import { parseNlIntent } from "../utils/exportIntent";

const { Text } = Typography;

const Eyebrow: React.FC = () => (
  <div className="app-eyebrow">
    <div className="app-eyebrow__left">
      <span className="app-eyebrow__mark" />
      <span>DB Query · Make data feel small</span>
    </div>
    <span className="app-eyebrow__hint">
      <CodeOutlined style={{ marginRight: 6 }} />
      SQL · 自然语言 · CSV / JSON 导出
    </span>
  </div>
);

export const Home: React.FC = () => {
  const [selectedDatabase, setSelectedDatabase] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<DatabaseMetadata | null>(null);
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState("");
  const [sql, setSql] = useState("SELECT * FROM ");
  const [executing, setExecuting] = useState(false);
  const [queryResult, setQueryResult] = useState<QueryResult | null>(null);
  const [activeTab, setActiveTab] = useState<"manual" | "natural">("manual");
  const [generatingSql, setGeneratingSql] = useState(false);
  const [nlError, setNlError] = useState<string | null>(null);
  const [exportPromptOpen, setExportPromptOpen] = useState(false);
  const [assistantHint, setAssistantHint] = useState<string | null>(null);

  useEffect(() => {
    if (selectedDatabase) {
      loadMetadata();
    } else {
      setMetadata(null);
    }
  }, [selectedDatabase]);

  const loadMetadata = async () => {
    if (!selectedDatabase) return;

    setLoading(true);
    try {
      const response = await apiClient.get<DatabaseMetadata>(
        `/api/v1/dbs/${selectedDatabase}`
      );
      setMetadata(response.data);
    } catch (error) {
      console.error("Failed to load metadata:", error);
      message.error("Failed to load database metadata");
    } finally {
      setLoading(false);
    }
  };

  const runQuery = async (
    sqlText: string,
    options?: { autoExport?: ExportFormat; askExport?: boolean }
  ): Promise<QueryResult | null> => {
    if (!selectedDatabase || !sqlText.trim()) {
      message.warning("请先输入 SQL");
      return null;
    }

    const askExport = options?.askExport !== false;
    setExecuting(true);
    setExportPromptOpen(false);
    setAssistantHint(null);

    try {
      const response = await apiClient.post<QueryResult>(
        `/api/v1/dbs/${selectedDatabase}/query`,
        { sql: sqlText.trim() }
      );
      setQueryResult(response.data);
      message.success(
        `查询完成 · ${response.data.rowCount} 行 · ${response.data.executionTimeMs}ms`
      );

      if (options?.autoExport && response.data.rowCount > 0) {
        exportQueryResult(response.data, options.autoExport, selectedDatabase);
        message.success(`已一键导出为 ${options.autoExport.toUpperCase()}`);
        setAssistantHint(
          `已按你的要求将 ${response.data.rowCount} 行结果导出为 ${options.autoExport.toUpperCase()} 文件。`
        );
      } else if (askExport && response.data.rowCount > 0) {
        setExportPromptOpen(true);
        setAssistantHint(
          "查询已完成。需要将这次查询结果导出为 CSV 或 JSON 文件吗？"
        );
      } else if (response.data.rowCount === 0) {
        setAssistantHint("查询成功，但没有返回数据行。");
      }

      return response.data;
    } catch (error: any) {
      message.error(error.response?.data?.detail || "Query execution failed");
      setQueryResult(null);
      return null;
    } finally {
      setExecuting(false);
    }
  };

  const handleExecuteQuery = async () => {
    await runQuery(sql, { askExport: true });
  };

  const handleExecuteAndExport = async (format: ExportFormat) => {
    await runQuery(sql, { autoExport: format, askExport: false });
  };

  const handleTableClick = (table: TableMetadata) => {
    const qualified =
      !table.schemaName || table.schemaName === "main"
        ? table.name
        : `${table.schemaName}.${table.name}`;
    setSql(`SELECT * FROM ${qualified} LIMIT 100`);
  };

  const handleRefreshMetadata = async () => {
    if (!selectedDatabase) return;
    try {
      await apiClient.post(`/api/v1/dbs/${selectedDatabase}/refresh`);
      message.success("Metadata refreshed");
      loadMetadata();
    } catch (error: any) {
      message.error("Failed to refresh metadata");
    }
  };

  const handleNaturalLanguage = async (prompt: string) => {
    if (!selectedDatabase) return;

    const intent = parseNlIntent(prompt);

    if (intent.kind === "export_only") {
      if (!queryResult || queryResult.rowCount === 0) {
        setNlError("当前没有可导出的查询结果，请先执行一次查询");
        message.warning("请先执行查询，再告诉我导出格式");
        return;
      }
      handleExport(intent.format);
      setAssistantHint(`好的，已按你的说法导出为 ${intent.format.toUpperCase()}。`);
      return;
    }

    setGeneratingSql(true);
    setNlError(null);
    try {
      const queryText =
        intent.kind === "query_and_export" ? intent.queryText : intent.queryText;
      const response = await apiClient.post<{ sql: string; explanation: string }>(
        `/api/v1/dbs/${selectedDatabase}/query/natural`,
        { prompt: queryText }
      );
      setSql(response.data.sql);
      setActiveTab("manual");

      if (intent.kind === "query_and_export") {
        message.success("已生成 SQL，正在执行并导出…");
        await runQuery(response.data.sql, {
          autoExport: intent.format,
          askExport: false,
        });
      } else {
        message.success("SQL 已生成，可继续编辑后执行");
        setAssistantHint(
          `${response.data.explanation || "SQL 已生成。"} 执行后我可以帮你导出为 CSV 或 JSON。`
        );
      }
    } catch (error: any) {
      const errorMsg = error.response?.data?.detail || "Failed to generate SQL";
      setNlError(errorMsg);
      message.error(errorMsg);
    } finally {
      setGeneratingSql(false);
    }
  };

  const doExport = (format: ExportFormat, result?: QueryResult) => {
    const data = result || queryResult;
    if (!data || !selectedDatabase) return;
    exportQueryResult(data, format, selectedDatabase);
    message.success(`已导出 ${data.rowCount} 行为 ${format.toUpperCase()}`);
    setExportPromptOpen(false);
    setAssistantHint(`已导出为 ${format.toUpperCase()} 文件。若还需另一种格式，点结果区按钮即可。`);
  };

  const handleExport = (format: ExportFormat) => {
    if (!queryResult || queryResult.rows.length === 0) {
      message.warning("暂无可导出数据");
      return;
    }

    if (queryResult.rows.length > 10000) {
      Modal.confirm({
        title: "数据量较大",
        icon: <ExclamationCircleOutlined />,
        content: `即将导出 ${queryResult.rowCount.toLocaleString()} 行，可能较慢。继续吗？`,
        onOk: () => doExport(format),
      });
      return;
    }

    doExport(format);
  };

  const tableColumns =
    queryResult?.columns.map((col) => ({
      title: col.name,
      dataIndex: col.name,
      key: col.name,
      ellipsis: true,
    })) || [];

  const exportModal = (
    <Modal
      title={
        <Space>
          <DownloadOutlined />
          导出查询结果
        </Space>
      }
        open={exportPromptOpen}
        onCancel={() => {
          setExportPromptOpen(false);
          setAssistantHint("好的，已跳过导出。之后仍可在结果区点击 CSV / JSON。");
        }}
        footer={[
          <Button
            key="skip"
            onClick={() => {
              setExportPromptOpen(false);
              setAssistantHint("好的，已跳过导出。之后仍可在结果区点击 CSV / JSON。");
            }}
          >
            暂不导出
          </Button>,
          <Button
            key="csv"
            icon={<FileExcelOutlined />}
            onClick={() => handleExport("csv")}
          >
            导出 CSV
          </Button>,
          <Button
            key="json"
            type="primary"
            icon={<FileTextOutlined />}
            onClick={() => handleExport("json")}
          >
            导出 JSON
          </Button>,
        ]}
      >
        <div className="export-modal-body">
          <p>
            查询成功，共返回 <Text strong>{queryResult?.rowCount ?? 0}</Text> 行数据。
          </p>
          <p>需要将这次查询结果导出为 CSV 或 JSON 文件吗？</p>
        </div>
      </Modal>
    );

  if (!selectedDatabase) {
    return (
      <div className="app-shell">
        <Eyebrow />
        <DatabaseSidebar
          selectedDatabase={selectedDatabase}
          onSelectDatabase={setSelectedDatabase}
        />
        <div className="main-stage main-stage--empty">
          <div className="empty-hero">
            <div className="empty-hero__orb" />
            <h2>从左侧选择一个数据库</h2>
            <p>添加连接后即可浏览表结构、写 SQL，或用自然语言生成查询并导出结果。</p>
          </div>
        </div>
        {exportModal}
      </div>
    );
  }

  if (loading) {
    return (
      <div className="app-shell">
        <Eyebrow />
        <DatabaseSidebar
          selectedDatabase={selectedDatabase}
          onSelectDatabase={setSelectedDatabase}
        />
        <div className="main-stage main-stage--loading">
          <Spin size="large" tip="加载元数据…" />
        </div>
        {exportModal}
      </div>
    );
  }

  if (!metadata) {
    return null;
  }

  return (
    <div className="app-shell">
      <Eyebrow />
      <DatabaseSidebar
        selectedDatabase={selectedDatabase}
        onSelectDatabase={setSelectedDatabase}
      />

      <aside className="schema-panel">
        <div className="schema-panel__header">
          <div className="schema-panel__title-row">
            <Space size={8}>
              <DatabaseOutlined />
              <h3 className="schema-panel__db-name">{selectedDatabase}</h3>
            </Space>
            <Button
              size="small"
              icon={<ReloadOutlined />}
              onClick={handleRefreshMetadata}
            >
              刷新
            </Button>
          </div>
        </div>
        <div className="schema-panel__search">
          <Input
            placeholder="搜索表 / 字段…"
            prefix={<SearchOutlined />}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            allowClear
          />
        </div>
        <div className="schema-panel__tree">
          <MetadataTree
            metadata={metadata}
            searchText={searchText}
            onTableClick={handleTableClick}
          />
        </div>
      </aside>

      <main className="main-stage">
        <div className="metric-row">
          <div className="metric-card" style={{ ["--accent" as string]: "#6FC2FF" }}>
            <div className="metric-card__head">
              <span className="metric-card__icon metric-card__icon--sky">
                <TableOutlined />
              </span>
              <span className="metric-card__label">Tables</span>
            </div>
            <span className="metric-card__value">{metadata.tables.length}</span>
          </div>
          <div className="metric-card" style={{ ["--accent" as string]: "#FFDE00" }}>
            <div className="metric-card__head">
              <span className="metric-card__icon metric-card__icon--sun">
                <EyeOutlined />
              </span>
              <span className="metric-card__label">Views</span>
            </div>
            <span className="metric-card__value">{metadata.views.length}</span>
          </div>
          <div className="metric-card" style={{ ["--accent" as string]: "#16AA98" }}>
            <div className="metric-card__head">
              <span className="metric-card__icon metric-card__icon--teal">
                <UnorderedListOutlined />
              </span>
              <span className="metric-card__label">Rows</span>
            </div>
            <span
              className={`metric-card__value ${queryResult ? "is-live" : "is-muted"}`}
            >
              {queryResult?.rowCount || 0}
            </span>
          </div>
          <div className="metric-card" style={{ ["--accent" as string]: "#FF7169" }}>
            <div className="metric-card__head">
              <span className="metric-card__icon metric-card__icon--coral">
                <FieldTimeOutlined />
              </span>
              <span className="metric-card__label">Time</span>
            </div>
            <span
              className={`metric-card__value ${queryResult ? "is-live" : "is-muted"}`}
            >
              {queryResult ? `${queryResult.executionTimeMs}ms` : "—"}
            </span>
          </div>
        </div>

        <Card
          className="panel-card panel-card--editor"
          title={
            <Space size={8}>
              <span className="panel-title-icon">
                <ThunderboltOutlined />
              </span>
              <span>查询编辑器</span>
            </Space>
          }
        >
          {activeTab === "manual" && (
            <div className="action-toolbar action-toolbar--editor">
              <Tooltip title="只跑 SQL，不导出">
                <Button
                  type="primary"
                  className="action-btn action-btn--run"
                  icon={<PlayCircleOutlined />}
                  onClick={handleExecuteQuery}
                  loading={executing}
                >
                  执行查询
                </Button>
              </Tooltip>
              <Tooltip title="执行后立即下载 CSV">
                <Button
                  className="action-btn action-btn--csv"
                  icon={<FileExcelOutlined />}
                  onClick={() => void handleExecuteAndExport("csv")}
                  loading={executing}
                >
                  执行并导出 CSV
                </Button>
              </Tooltip>
              <Tooltip title="执行后立即下载 JSON">
                <Button
                  className="action-btn action-btn--json"
                  icon={<FileTextOutlined />}
                  onClick={() => void handleExecuteAndExport("json")}
                  loading={executing}
                >
                  执行并导出 JSON
                </Button>
              </Tooltip>
            </div>
          )}
          <Tabs
            activeKey={activeTab}
            onChange={(key) => setActiveTab(key as "manual" | "natural")}
            items={[
              {
                key: "manual",
                label: (
                  <span className="tab-label">
                    <CodeOutlined /> 手动 SQL
                  </span>
                ),
                children: (
                  <div className="sql-editor-shell">
                    <SqlEditor
                      value={sql}
                      onChange={(value) => setSql(value || "")}
                      height="200px"
                    />
                  </div>
                ),
              },
              {
                key: "natural",
                label: (
                  <span className="tab-label">
                    <CommentOutlined /> 自然语言
                  </span>
                ),
                children: (
                  <div style={{ paddingTop: 4 }}>
                    <NaturalLanguageInput
                      onGenerateSQL={handleNaturalLanguage}
                      loading={generatingSql || executing}
                      error={nlError}
                    />
                  </div>
                ),
              },
            ]}
          />
        </Card>

        {assistantHint && (
          <div className="assistant-prompt panel-card" role="status">
            <div className="assistant-prompt__avatar">
              <RobotOutlined />
            </div>
            <div className="assistant-prompt__body">
              <div className="assistant-prompt__title">AI 助手</div>
              <p>{assistantHint}</p>
              {exportPromptOpen && (
                <Space size={8} wrap>
                  <Button
                    className="action-btn action-btn--csv"
                    size="small"
                    icon={<FileExcelOutlined />}
                    onClick={() => handleExport("csv")}
                  >
                    导出 CSV
                  </Button>
                  <Button
                    className="action-btn action-btn--json"
                    size="small"
                    icon={<FileTextOutlined />}
                    onClick={() => handleExport("json")}
                  >
                    导出 JSON
                  </Button>
                  <Button
                    size="small"
                    type="text"
                    onClick={() => {
                      setExportPromptOpen(false);
                      setAssistantHint("好的，已跳过导出。");
                    }}
                  >
                    暂不需要
                  </Button>
                </Space>
              )}
            </div>
          </div>
        )}

        {queryResult && (
          <Card
            className="panel-card"
            title={
              <Space size={10}>
                <span className="panel-title-icon panel-title-icon--result">
                  <PartitionOutlined />
                </span>
                <span>查询结果</span>
                <span className="results-meta">
                  <UnorderedListOutlined /> {queryResult.rowCount} rows
                  <span className="results-meta__dot">·</span>
                  <FieldTimeOutlined /> {queryResult.executionTimeMs}ms
                </span>
              </Space>
            }
            extra={
              <div className="action-toolbar action-toolbar--compact">
                <Button
                  className="action-btn action-btn--csv"
                  size="small"
                  icon={<FileExcelOutlined />}
                  onClick={() => handleExport("csv")}
                >
                  导出 CSV
                </Button>
                <Button
                  className="action-btn action-btn--json"
                  size="small"
                  icon={<FileTextOutlined />}
                  onClick={() => handleExport("json")}
                >
                  导出 JSON
                </Button>
              </div>
            }
          >
            <Table
              columns={tableColumns}
              dataSource={queryResult.rows}
              rowKey={(_record, index) => index?.toString() || "0"}
              pagination={{
                pageSize: 50,
                showSizeChanger: true,
                showTotal: (total) => `共 ${total} 行`,
                pageSizeOptions: [10, 20, 50, 100],
              }}
              scroll={{ x: "max-content", y: "calc(100vh - 520px)" }}
              size="middle"
            />
          </Card>
        )}
      </main>

      {exportModal}
    </div>
  );
};
