/** Query result table with pagination and export actions. */

import React, { useState } from "react";
import { Table, Tag, Button, Space, Dropdown, message } from "antd";
import {
  DownloadOutlined,
  FileExcelOutlined,
  FileTextOutlined,
} from "@ant-design/icons";
import type { MenuProps } from "antd";
import { QueryResult } from "../types/query";
import { exportQueryResult, ExportFormat } from "../utils/export";

interface ResultTableProps {
  result: QueryResult | null;
  loading?: boolean;
  databaseName?: string;
  onExport?: (format: ExportFormat) => void;
}

export const ResultTable: React.FC<ResultTableProps> = ({
  result,
  loading = false,
  databaseName = "query",
  onExport,
}) => {
  const [pagination, setPagination] = useState({
    current: 1,
    pageSize: 50,
  });
  const [exporting, setExporting] = useState(false);

  if (!result) {
    return null;
  }

  const handleExport = (format: ExportFormat) => {
    try {
      setExporting(true);
      if (onExport) {
        onExport(format);
      } else {
        exportQueryResult(result, format, databaseName);
        message.success(`已导出为 ${format.toUpperCase()} 文件`);
      }
    } catch (err) {
      console.error(err);
      message.error("导出失败，请重试");
    } finally {
      setExporting(false);
    }
  };

  const exportMenuItems: MenuProps["items"] = [
    {
      key: "csv",
      icon: <FileExcelOutlined />,
      label: "导出为 CSV",
      onClick: () => handleExport("csv"),
    },
    {
      key: "json",
      icon: <FileTextOutlined />,
      label: "导出为 JSON",
      onClick: () => handleExport("json"),
    },
  ];

  const columns = result.columns.map((col) => ({
    title: col.name,
    dataIndex: col.name,
    key: col.name,
    render: (value: any) => {
      if (value === null || value === undefined) {
        return <Tag color="default">NULL</Tag>;
      }
      if (typeof value === "boolean") {
        return value ? "✓" : "✗";
      }
      if (value instanceof Date) {
        return value.toLocaleString();
      }
      return String(value);
    },
  }));

  const handleTableChange = (newPagination: any) => {
    setPagination({
      current: newPagination.current,
      pageSize: newPagination.pageSize,
    });
  };

  return (
    <div>
      <div
        style={{
          marginBottom: 16,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 8,
        }}
      >
        <Space>
          <Tag color="blue">Rows: {result.rowCount}</Tag>
          <Tag color="green">Execution Time: {result.executionTimeMs}ms</Tag>
        </Space>
        <Dropdown menu={{ items: exportMenuItems }} placement="bottomRight">
          <Button icon={<DownloadOutlined />} loading={exporting}>
            导出结果
          </Button>
        </Dropdown>
      </div>
      <Table
        columns={columns}
        dataSource={result.rows.map((row, index) => ({
          ...row,
          key: index,
        }))}
        loading={loading}
        pagination={{
          current: pagination.current,
          pageSize: pagination.pageSize,
          total: result.rowCount,
          showSizeChanger: true,
          showTotal: (total) => `Total ${total} rows`,
          pageSizeOptions: ["10", "50", "100", "500"],
        }}
        onChange={handleTableChange}
        scroll={{ x: "max-content" }}
      />
    </div>
  );
};
