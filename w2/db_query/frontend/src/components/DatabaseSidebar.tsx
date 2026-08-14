/** Custom sidebar for database management. */

import React, { useState, useEffect } from "react";
import {
  Button,
  Space,
  Typography,
  Input,
  Modal,
  Form,
  message,
  Popconfirm,
  Spin,
} from "antd";
import {
  PlusOutlined,
  DatabaseOutlined,
  DeleteOutlined,
  CheckCircleFilled,
  ExclamationCircleFilled,
} from "@ant-design/icons";
import { apiClient } from "../services/api";

const { Text } = Typography;

interface Database {
  name: string;
  url: string;
  description?: string;
  status: string;
}

interface DatabaseSidebarProps {
  selectedDatabase: string | null;
  onSelectDatabase: (dbName: string) => void;
}

export const DatabaseSidebar: React.FC<DatabaseSidebarProps> = ({
  selectedDatabase,
  onSelectDatabase,
}) => {
  const [databases, setDatabases] = useState<Database[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [form] = Form.useForm();

  useEffect(() => {
    loadDatabases();
  }, []);

  const loadDatabases = async () => {
    setLoading(true);
    try {
      const response = await apiClient.get<Database[]>("/api/v1/dbs");
      setDatabases(response.data);

      if (!selectedDatabase && response.data.length > 0) {
        onSelectDatabase(response.data[0]?.name || "");
      }
    } catch (error) {
      message.error("Failed to load databases");
    } finally {
      setLoading(false);
    }
  };

  const handleAddDatabase = async (values: any) => {
    try {
      await apiClient.put(`/api/v1/dbs/${values.name}`, {
        url: values.url,
        description: values.description,
      });
      message.success("Database added successfully");
      setModalOpen(false);
      form.resetFields();
      loadDatabases();
    } catch (error: any) {
      message.error(error.response?.data?.detail || "Failed to add database");
    }
  };

  const handleDeleteDatabase = async (dbName: string) => {
    try {
      await apiClient.delete(`/api/v1/dbs/${dbName}`);
      message.success("Database deleted successfully");
      if (selectedDatabase === dbName) {
        const remaining = databases.filter((db) => db.name !== dbName);
        onSelectDatabase(remaining.length > 0 ? remaining[0]?.name || "" : "");
      }
      loadDatabases();
    } catch (error: any) {
      message.error(error.response?.data?.detail || "Failed to delete database");
    }
  };

  return (
    <aside className="db-sidebar">
      <div className="db-sidebar__header">
        <div className="db-sidebar__brand">
          <div className="db-sidebar__brand-icon">
            <DatabaseOutlined />
          </div>
          <div>
            <p className="db-sidebar__brand-title">DB Query</p>
            <p className="db-sidebar__brand-sub">智能数据库工作台</p>
          </div>
        </div>
        <Button
          type="primary"
          icon={<PlusOutlined />}
          onClick={() => setModalOpen(true)}
          block
        >
          添加数据库
        </Button>
      </div>

      <div className="db-sidebar__list">
        {loading ? (
          <div style={{ textAlign: "center", padding: 24 }}>
            <Spin />
          </div>
        ) : databases.length === 0 ? (
          <Text type="secondary" style={{ fontSize: 12, display: "block", padding: 8 }}>
            还没有连接，点上方按钮添加一个 PostgreSQL / MySQL。
          </Text>
        ) : (
          databases.map((db) => (
            <div
              key={db.name}
              className={`db-item${selectedDatabase === db.name ? " is-active" : ""}`}
              onClick={() => onSelectDatabase(db.name)}
            >
              <Space style={{ width: "100%", justifyContent: "space-between" }}>
                <Space size={8}>
                  {db.status === "active" ? (
                    <CheckCircleFilled style={{ color: "#16AA98", fontSize: 13 }} />
                  ) : (
                    <ExclamationCircleFilled style={{ color: "#FF7169", fontSize: 13 }} />
                  )}
                  <span className="db-item__name">{db.name}</span>
                </Space>
                <Popconfirm
                  title="删除数据库"
                  description="确定删除这个数据库连接吗？"
                  onConfirm={(e) => {
                    e?.stopPropagation();
                    handleDeleteDatabase(db.name);
                  }}
                  onCancel={(e) => e?.stopPropagation()}
                  okText="删除"
                  cancelText="取消"
                >
                  <Button
                    type="text"
                    size="small"
                    icon={<DeleteOutlined />}
                    onClick={(e) => e.stopPropagation()}
                    danger
                  />
                </Popconfirm>
              </Space>
              {db.description && <div className="db-item__desc">{db.description}</div>}
            </div>
          ))
        )}
      </div>

      <Modal
        title="添加数据库连接"
        open={modalOpen}
        onCancel={() => {
          setModalOpen(false);
          form.resetFields();
        }}
        footer={null}
        destroyOnClose
      >
        <Form form={form} layout="vertical" onFinish={handleAddDatabase} style={{ marginTop: 12 }}>
          <Form.Item
            label="名称"
            name="name"
            rules={[
              { required: true, message: "请输入数据库名称" },
              {
                pattern: /^[a-zA-Z0-9_-]+$/,
                message: "仅允许字母、数字、下划线和短横线",
              },
            ]}
          >
            <Input placeholder="例如 my-database" size="large" />
          </Form.Item>

          <Form.Item
            label="连接 URL"
            name="url"
            rules={[
              { required: true, message: "请输入连接 URL" },
              {
                pattern: /^(postgresql|postgres|mysql|sqlite):\/\/.+/,
                message: "需要合法的 PostgreSQL / MySQL / SQLite URL",
              },
            ]}
          >
            <Input
              placeholder="postgresql://... 或 mysql://... 或 sqlite:///C:/data/demo.db"
              size="large"
            />
          </Form.Item>

          <Form.Item label="描述（可选）" name="description">
            <Input.TextArea placeholder="简短说明" rows={3} maxLength={200} />
          </Form.Item>

          <Form.Item style={{ marginBottom: 0 }}>
            <Space style={{ width: "100%", justifyContent: "flex-end" }}>
              <Button onClick={() => setModalOpen(false)}>取消</Button>
              <Button type="primary" htmlType="submit" size="large">
                添加
              </Button>
            </Space>
          </Form.Item>
        </Form>
      </Modal>
    </aside>
  );
};
