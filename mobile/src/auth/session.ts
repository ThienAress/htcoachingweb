import {
  appleLinkRequest, appleLinkResponse, appleLoginRequest, authResponse, avatarResponse, browserLoginRequest, googleLoginRequest,
  contactRequest, contactResponse,
  deleteAccountRequest, deleteAccountResponse, logoutResponse, meResponse, refreshRequest,
  reauthenticationRequest, revokeOthersResponse, revokeSessionResponse, seenLossesOf,
  sessionParams, sessionsResponse,
  type AppleLoginRequest, type AuthData, type BrowserLoginRequest, type ContactRequest, type DeletionPreview, type GoogleLoginRequest, type Me, type RefreshReason,
} from "@htcoaching/contracts";
import { ApiError, causeOf, check, userMessage, type Client, type RequestOptions, type ResponseSchema } from "../api/client";
import { createMealsApi } from "../api/meals";
import { createMealScansApi } from "../api/mealScans";
import { createCheckinsApi } from "../api/checkins";
import { createCoachClientsApi } from "../api/coachClients";
import { createCoachPlansApi } from "../api/coachPlans";
import { createCoachGoalsApi } from "../api/coachGoals";
import { createPracticeCenterApi } from "../api/practiceCenter";
import { createCoachAssessmentsApi } from "../api/coachAssessments";
import { createCoachOnlineApi } from "../api/coachOnline";
import { createCoachPackagesApi } from "../api/coachPackages";
import { createCoachContractsApi, createMyContractsApi } from "../api/contracts";
import { createCoachMealsApi } from "../api/coachMeals";
import { createOnlineWorkoutsApi } from "../api/onlineWorkouts";
import { createSelfAssessmentsApi } from "../api/selfAssessments";
import { createWorkoutsApi } from "../api/workouts";
import { createCatalogReviewsApi } from "../api/catalogReviews";
import { createNutritionApi } from "../api/nutrition";
import { createAssistantApi } from "../api/assistant";
import { createCustomerApi } from "../api/customer";
import { createF1CustomersApi } from "../api/f1Customers";
import { createJournalApi } from "../api/journal";
import { createProgressApi } from "../api/progress";
import type { MobileDevice } from "../device";
import type { TokenStore } from "./tokenStore";

export type Login =
  | { provider: "google"; body: GoogleLoginRequest }
  | { provider: "apple"; body: AppleLoginRequest }
  | { provider: "browser"; body: BrowserLoginRequest };

const loginRequests = { google: googleLoginRequest, apple: appleLoginRequest, browser: browserLoginRequest };

type State =
  | { phase: "loading" }
  | { phase: "guest" | "clearFailed"; accountDeleted?: boolean }
  | { phase: "unavailable"; message: string; offline?: boolean }
  | { phase: "outdated"; signedIn: boolean }
  | { phase: "active"; profile: Me };

const expired = () => new ApiError("Phiên đã hết hạn. Vui lòng đăng nhập lại.", 401);
const outdated = (error: unknown) => error instanceof ApiError && error.code === "APP_UPDATE_REQUIRED";
const sessionRejected = (error: unknown): error is ApiError =>
  error instanceof ApiError && (error.status === 401 || error.code === "REFRESH_INVALID");

export class Session {
  readonly checkins = createCheckinsApi(this.request.bind(this));
  readonly coachClients = createCoachClientsApi(this.request.bind(this));
  readonly coachPlans = createCoachPlansApi(this.request.bind(this));
  readonly coachGoals = createCoachGoalsApi(this.request.bind(this));
  readonly coachAssessments = createCoachAssessmentsApi(this.request.bind(this));
  readonly coachOnline = createCoachOnlineApi(this.request.bind(this));
  readonly coachPackages = createCoachPackagesApi(this.request.bind(this));
  readonly coachContracts = createCoachContractsApi(this.request.bind(this));
  readonly contracts = createMyContractsApi(this.request.bind(this));
  readonly coachMeals = createCoachMealsApi(this.request.bind(this));
  readonly practiceCenter = createPracticeCenterApi(this.request.bind(this));
  readonly f1Customers = createF1CustomersApi(this.request.bind(this));
  readonly meals = createMealsApi(this.request.bind(this));
  readonly mealScans = createMealScansApi(this.request.bind(this));
  readonly workouts = createWorkoutsApi(this.request.bind(this));
  readonly onlineWorkouts = createOnlineWorkoutsApi(this.request.bind(this));
  readonly selfAssessments = createSelfAssessmentsApi(this.request.bind(this));
  readonly reviews = createCatalogReviewsApi(this.request.bind(this));
  readonly nutrition = createNutritionApi(this.request.bind(this));
  readonly assistant = createAssistantApi(this.request.bind(this));
  readonly customer = createCustomerApi(this.request.bind(this));
  readonly journal = createJournalApi(this.request.bind(this));
  readonly progress = createProgressApi(this.request.bind(this));
  private state: State = { phase: "loading" };
  private listeners = new Set<() => void>();
  private access?: { value: string; rotation?: Promise<void> };
  private epoch = 0;
  private eraseOnExit = false;
  private refreshing?: Promise<void>;
  private restoring?: Promise<void>;
  private writes = Promise.resolve();

  constructor(
    private readonly client: Client,
    private readonly store: TokenStore,
    private readonly reason: () => RefreshReason,
    readonly device?: MobileDevice,
  ) {}

  // Máy chủ báo bản quá cũ ở bất kỳ yêu cầu nào thì dừng gửi nền, giữ bữa đang chờ và chỉ hiện lời nhắc cập nhật.
  private send: Client = async (path, schema, options) => {
    try {
      return await this.client(path, schema, options);
    } catch (error) {
      if (outdated(error)) {
        this.device?.pause();
        this.update({ phase: "outdated", signedIn: !!this.access });
      }
      throw error;
    }
  };

  snapshot = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private update(state: State) {
    this.state = state;
    this.listeners.forEach(listener => listener());
  }

  private check(epoch: number) {
    if (epoch !== this.epoch) throw expired();
  }

  // Ghi và xóa Keychain theo đúng thứ tự ngay cả khi đổi tài khoản giữa hai lần await.
  private write(action: () => Promise<void>) {
    const result = this.writes.then(action);
    this.writes = result.catch(() => undefined);
    return result;
  }

  private async clear(epoch: number, accountDeleted = false) {
    if (epoch !== this.epoch) return;
    const next = ++this.epoch;
    const notice = accountDeleted ? { accountDeleted: true } : {};
    this.access = undefined;
    this.refreshing = undefined;
    this.restoring = undefined;
    this.device?.pause();
    this.update({ phase: "loading" });
    try {
      await this.write(async () => {
        try {
          if (accountDeleted || this.eraseOnExit) this.device?.erase();
          this.eraseOnExit = false;
        } finally {
          await this.store.clear();
        }
      });
      if (next === this.epoch) this.update({ phase: "guest", ...notice });
    } catch {
      if (next === this.epoch) this.update({ phase: "clearFailed", ...notice });
    }
  }

  private async accept(epoch: number, data: AuthData) {
    this.check(epoch);
    try {
      await this.write(() => this.store.save(data.refreshToken));
    } catch {
      await this.clear(epoch);
      throw new ApiError("Không lưu được phiên trên thiết bị. Vui lòng đăng nhập lại.");
    }
    this.check(epoch);
    this.access = { value: data.accessToken };
  }

  private async rotate(epoch: number, saved?: string) {
    const refreshToken = saved ?? await this.store.read();
    this.check(epoch);
    const input = refreshRequest.safeParse({ refreshToken, reason: this.reason() });
    if (!input.success) throw expired();
    const data = await this.send("/auth/refresh", authResponse, { method: "POST", body: input.data });
    await this.accept(epoch, data);
  }

  private refresh(epoch: number, saved?: string) {
    this.check(epoch);
    if (!this.refreshing) {
      this.refreshing = this.rotate(epoch, saved).finally(() => {
        if (epoch === this.epoch) this.refreshing = undefined;
      });
    }
    return this.refreshing;
  }

  private async request<T>(
    path: string, schema: ResponseSchema<T>, options: RequestOptions = {},
    discard?: (data: T) => Promise<void>,
  ) {
    const epoch = this.epoch;
    const original = this.access;
    if (!original && this.state.phase !== "active") throw expired();
    const attempt = async (accessToken: string) => {
      const data = await this.send(path, schema, { ...options, accessToken });
      if (epoch !== this.epoch && discard) await discard(data);
      this.check(epoch);
      return data;
    };
    if (original) {
      try {
        return await attempt(original.value);
      } catch (error) {
        this.check(epoch);
        if (!sessionRejected(error)) throw error;
        if (error.code === "REFRESH_INVALID") {
          await this.clear(epoch);
          throw error;
        }
      }
    }

    try {
      // Chỉ các yêu cầu đã gửi cùng access mới chia sẻ cả kết quả lỗi khi 401 về muộn.
      if (original && this.access === original) {
        this.access = undefined;
        original.rotation = this.refresh(epoch);
      }
      if (!this.access) await (original?.rotation ?? this.refresh(epoch));
      this.check(epoch);
      if (!this.access) throw new ApiError();
      return await attempt(this.access.value);
    } catch (error) {
      if (sessionRejected(error)) await this.clear(epoch);
      throw error instanceof ApiError ? error : new ApiError();
    }
  }

  private async loadProfile(epoch: number) {
    this.check(epoch);
    const profile = await this.request("/me", meResponse);
    this.check(epoch);
    if (profile.role === "user") this.device?.start(profile.id, this.meals);
    else this.device?.erase();
    this.update({ phase: "active", profile });
  }

  readonly contact = () => this.request("/me/profile", contactResponse);

  async changeContact(input: ContactRequest) {
    const contact = await this.request("/me/profile", contactResponse, { method: "PATCH", body: check(contactRequest.safeParse(input)) });
    if (this.state.phase === "active") this.update({ phase: "active", profile: { ...this.state.profile, name: contact.name } });
    return contact;
  }

  async changeAvatar(uri: string) {
    const { avatar } = await this.request("/me/avatar", avatarResponse, { method: "PUT", photo: { uri } });
    if (this.state.phase === "active") this.update({ phase: "active", profile: { ...this.state.profile, avatar } });
  }

  private async authenticate(login: Login) {
    const input = loginRequests[login.provider].safeParse(login.body);
    if (!input.success) throw new ApiError();
    return this.send("/auth/" + login.provider, authResponse, { method: "POST", body: input.data });
  }

  async login(login: Login) {
    this.device?.pause();
    const epoch = ++this.epoch;
    const data = await this.authenticate(login);
    await this.accept(epoch, data);
    await this.restore();
  }

  private endSession(accessToken: string) {
    return this.send("/auth/logout", logoutResponse, { method: "POST", accessToken }).catch(() => undefined);
  }

  async adminSessionId() {
    if (this.state.phase !== "active" || this.state.profile.role !== "admin") throw expired();
    const current = (await this.listDevices()).filter(device => device.current);
    if (current.length !== 1) throw expired();
    return current[0]!.id;
  }

  private async verifyAdmin(login: Login) {
    if (login.provider === "browser") throw new ApiError("Hãy đăng nhập lại bằng đúng tài khoản quản trị.");
    const proof = login.provider === "google"
      ? { provider: login.provider, idToken: login.body.idToken, nonce: login.body.nonce }
      : { provider: login.provider, identityToken: login.body.identityToken, rawNonce: login.body.rawNonce };
    const input = reauthenticationRequest.safeParse(proof);
    if (!input.success) throw new ApiError("Hãy đăng nhập lại bằng đúng tài khoản quản trị.");
    // Nếu đăng xuất trong lúc máy chủ thay phiên, thu hồi cả phiên vừa cấp.
    return this.request("/auth/reauthentications", authResponse, { method: "POST", body: input.data },
      async data => { await this.endSession(data.accessToken); });
  }

  async reauthenticate(login: Login) {
    if (this.state.phase !== "active" || this.state.profile.role === "trainer") throw expired();
    const epoch = this.epoch;
    const { id: owner, role } = this.state.profile;
    const admin = role === "admin";
    const data = admin ? await this.verifyAdmin(login) : await this.authenticate(login);
    if (epoch !== this.epoch || data.user.id !== owner || data.user.role !== role) {
      await this.endSession(data.accessToken);
      this.check(epoch);
      if (admin) throw new ApiError("Hãy đăng nhập lại bằng đúng tài khoản quản trị.");
      throw new ApiError("Vui lòng đăng nhập lại bằng đúng tài khoản bạn muốn xóa.");
    }

    // Lượt làm mới cũ không được ghi đè phiên tương tác, kể cả khi phản hồi về muộn.
    const previous = this.access;
    const next = ++this.epoch;
    this.access = undefined;
    this.refreshing = this.accept(next, data);
    try {
      await this.refreshing;
    } catch (error) {
      await this.endSession(data.accessToken);
      throw error;
    } finally {
      if (next === this.epoch) this.refreshing = undefined;
    }
    // Với quản trị viên, máy chủ đã thay thế phiên cũ trong cùng giao dịch.
    if (admin) return;
    if (next === this.epoch) this.device?.start(owner, this.meals);
    if (previous && previous.value !== data.accessToken) void this.endSession(previous.value);
  }

  /** `seen` là bản xem trước khách đang nhìn. Quyền lợi vừa đổi thì máy chủ từ chối để khách xem lại. */
  async deleteAccount(acknowledgedLosses: boolean, seen?: DeletionPreview) {
    if (this.state.phase !== "active" || this.state.profile.role !== "user") throw expired();
    const epoch = this.epoch;
    const input = deleteAccountRequest.safeParse({
      confirm: true, acknowledgedLosses, ...(seen && { seenLosses: seenLossesOf(seen) }),
    });
    if (!input.success) throw new ApiError();
    const owner = this.state.profile.id;
    if (this.device) await this.device.beforeExit();
    this.check(epoch);
    try {
      const result = await this.request("/me", deleteAccountResponse, { method: "DELETE", body: input.data });
      await this.clear(epoch, true);
      return result;
    } catch (error) {
      if (epoch === this.epoch) this.device?.start(owner, this.meals);
      throw error;
    }
  }

  private async resume(epoch: number) {
    this.update({ phase: "loading" });
    try {
      if (!this.access) {
        const saved = await this.store.read();
        this.check(epoch);
        if (!saved) {
          this.update({ phase: "guest" });
          return;
        }
        await this.refresh(epoch, saved);
      }
      await this.loadProfile(epoch);
    } catch (error) {
      if (epoch !== this.epoch) return;
      if (sessionRejected(error)) {
        await this.clear(epoch);
        return;
      }
      if (!outdated(error)) this.update({ phase: "unavailable", message: userMessage(error), ...causeOf(error) === "offline" && { offline: true } });
    }
  }

  restore() {
    const epoch = this.epoch;
    this.restoring ??= this.resume(epoch).finally(() => {
      if (this.epoch === epoch) this.restoring = undefined;
    });
    return this.restoring;
  }

  async logout() {
    const epoch = this.epoch;
    this.eraseOnExit = true;
    if (this.state.phase === "clearFailed") return this.clear(epoch, this.state.accountDeleted);
    try {
      if (this.device) await this.device.beforeExit();
      this.check(epoch);
      if (this.access || (this.state.phase === "active" && !this.refreshing)) {
        await this.request("/auth/logout", logoutResponse, { method: "POST" });
      }
    } catch {
      // Mất mạng vẫn phải kết thúc phiên trên máy.
    } finally {
      await this.clear(epoch);
    }
  }

  async listDevices() {
    const result = await this.request("/auth/sessions", sessionsResponse);
    return result.sessions;
  }

  async revokeDevice(id: string | null) {
    const path = "/auth/sessions";
    if (id === null) {
      const result = await this.request(path, revokeOthersResponse, { method: "DELETE" });
      return result.revokedCount;
    }
    if (!sessionParams.safeParse({ id }).success) throw new ApiError();
    await this.request(path + "/" + id, revokeSessionResponse, { method: "DELETE" });
    return 1;
  }

  async linkApple(body: AppleLoginRequest) {
    const input = appleLinkRequest.safeParse(body);
    if (!input.success) throw new ApiError();
    await this.request("/auth/identities/apple", appleLinkResponse, { method: "POST", body: input.data });
  }
}
