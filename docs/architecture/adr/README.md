# Architecture Decision Records

ADR ghi lại quyết định kiến trúc bền, không thay thế spec hoặc implementation plan.

Chỉ tạo ADR khi quyết định đồng thời:

1. Khó hoặc tốn kém để đảo ngược.
2. Sẽ gây bất ngờ nếu maintainer tương lai không biết lý do.
3. Có trade-off thật giữa các phương án.

## Convention

- Filename: `NNNN-<kebab-case-decision>.md`, bắt đầu từ `0001`.
- Dùng [template](./0000-template.md).
- Status: `PROPOSED`, `ACCEPTED`, `SUPERSEDED` hoặc `REJECTED`.
- ADR mới supersede ADR cũ bằng link hai chiều; không sửa lịch sử để giả như quyết định cũ chưa từng tồn tại.
- Không chứa secret, PII, production payload hoặc task progress.

## Records

- [ADR 0001: Bind staging AI acceptance to a runtime cohort](./0001-bind-staging-ai-acceptance-to-a-runtime-cohort.md)
- [ADR 0002: API naming rules without URL versioning](./0002-api-naming-and-versioning.md)
- [ADR 0003: Giữ React + Vite cho web, chuyển TypeScript theo lớp; chưa chuyển Next.js](./0003-keep-react-vite-and-adopt-typescript-incrementally.md) (PROPOSED)
- [ADR 0004: App di động React Native + Expo, khách trước rồi chế độ HLV/admin; kiểm chứng bằng prototype và bản thử nghiệm kín](./0004-mobile-app-with-react-native-and-expo.md) (PROPOSED)
- [ADR 0005: Phiên theo thiết bị, định danh theo `sub` và token Bearer cho app](./0005-per-device-sessions-provider-identities-and-app-bearer-tokens.md) (PROPOSED)
- [ADR 0006: Giữ một repo, thêm `mobile/` và gói hợp đồng `packages/contracts`](./0006-single-repo-with-shared-contracts-package.md) (PROPOSED)
- [ADR 0007: Namespace `/api/v1` cho hợp đồng dùng chung web và app](./0007-api-v1-namespace-for-shared-web-and-app-contract.md) (PROPOSED)
