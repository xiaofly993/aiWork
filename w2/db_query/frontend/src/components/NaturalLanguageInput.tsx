/** Natural language query input component. */

import React, { useState } from "react";
import { Input, Button, Space, Typography, Alert } from "antd";
import { SendOutlined, LoadingOutlined } from "@ant-design/icons";

const { TextArea } = Input;
const { Text } = Typography;

interface NaturalLanguageInputProps {
  onGenerateSQL: (prompt: string) => void;
  loading?: boolean;
  error?: string | null;
}

export const NaturalLanguageInput: React.FC<NaturalLanguageInputProps> = ({
  onGenerateSQL,
  loading = false,
  error = null,
}) => {
  const [prompt, setPrompt] = useState("");

  const handleSubmit = () => {
    if (prompt.trim()) {
      onGenerateSQL(prompt.trim());
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
      handleSubmit();
    }
  };

  return (
    <Space direction="vertical" style={{ width: "100%" }} size={12}>
      <div>
        <Text strong style={{ fontSize: 13 }}>
          用自然语言描述查询；也可说「导出为 CSV」或「…并导出为 JSON」
        </Text>
        <Text type="secondary" style={{ fontSize: 12, marginLeft: 8 }}>
          支持中英文
        </Text>
      </div>

      <TextArea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={
          "例如：查询所有已完成订单并导出为 CSV\n或：导出为 JSON\n或：Show top 10 products by price"
        }
        rows={4}
        disabled={loading}
      />

      {error && (
        <Alert message="生成失败" description={error} type="error" closable showIcon />
      )}

      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <Text type="secondary" style={{ fontSize: 12 }}>
          Cmd/Ctrl + Enter 生成
        </Text>
        <Button
          type="primary"
          icon={loading ? <LoadingOutlined /> : <SendOutlined />}
          onClick={handleSubmit}
          loading={loading}
          disabled={!prompt.trim() || loading}
          size="large"
        >
          生成 SQL
        </Button>
      </div>
    </Space>
  );
};
