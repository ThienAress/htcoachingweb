import { BrowserRouter, Navigate, Routes, Route, useNavigate } from "react-router-dom";
import { useEffect, useState, useCallback, lazy, Suspense } from "react";

import { AuthProvider } from "./context/AuthContext";
import { setNavigate } from "./utils/navigation";

import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

import MainLayout from "./layouts/MainLayout";
import AdminLayout from "./layouts/AdminLayout";
import TrainerLayout from "./layouts/TrainerLayout";
import AdminRoute from "./routes/AdminRoute";
import AuthenticatedRoute from "./routes/AuthenticatedRoute";
import F1Route from "./routes/F1Route";
import TodayPlatformRoute from "./routes/TodayPlatformRoute";
import GlobalLoading from "./components/GlobalLoading";
import DeferredChatPanel from "./components/ChatWidget/DeferredChatPanel";
import WebVitalsReporter from "./components/WebVitalsReporter";
import AnalyticsPageViewTracker from "./components/AnalyticsPageViewTracker";

// Lazy-loaded pages (Code Splitting)
const Home = lazy(() => import("./pages/Home"));
const Login = lazy(() => import("./pages/Login"));
const LoginSuccess = lazy(() => import("./pages/LoginSuccess"));
const NotFound = lazy(() => import("./pages/NotFound"));
const PrivacyPage = lazy(() => import("./pages/legal/PrivacyPage"));
const AccountDeletionPage = lazy(() => import("./pages/legal/AccountDeletionPage"));

const Orders = lazy(() => import("./pages/admin/Orders"));
const Checkin = lazy(() => import("./pages/admin/Checkin"));
const CheckinHistory = lazy(() => import("./pages/admin/CheckinHistory"));
const MyHistory = lazy(() => import("./pages/MyHistory"));
const TrainerDashboard = lazy(() => import("./pages/trainer/Dashboard"));
const TrainerClientWorkspace = lazy(() =>
  import("./pages/trainer/TrainerClientWorkspace.jsx").then((module) => ({
    default: module.TrainerClientWorkspace,
  })),
);

const UserManagement = lazy(() => import("./pages/admin/UserManagement"));
const ContactMessages = lazy(() => import("./pages/admin/ContactMessages"));
const FoodManagement = lazy(() => import("./pages/admin/FoodManagement"));
const BookingManagement = lazy(() => import("./pages/admin/BookingManagement"));
const PricingManagement = lazy(() => import("./pages/admin/PricingManagement"));
const SeoAnalyticsPage = lazy(() => import("./pages/admin/SeoAnalyticsPage"));
const ServiceAccessPoliciesPage = lazy(() => import("./pages/admin/ServiceAccessPoliciesPage"));
const TrainerCoordinationPage = lazy(() =>
  import("./pages/admin/trainer-coordination/TrainerCoordinationPage"),
);
const PracticeCenter = lazy(() => import("./pages/shared/PracticeCenter"));
const SkillRadarPage = lazy(() => import("./pages/admin/SkillRadarPage"));
const ExerciseManagement = lazy(() => import("./pages/admin/ExerciseManagement"));
const ExerciseSuggestionsManagement = lazy(() => import("./pages/admin/ExerciseSuggestionsManagement"));
const CustomerStoryManagement = lazy(() => import("./pages/admin/CustomerStoryManagement"));
const TrainerManagement = lazy(() => import("./pages/admin/TrainerManagement"));
const TrainerProfileEditor = lazy(() => import("./pages/admin/TrainerProfileEditor"));
const SiteSettings = lazy(() => import("./pages/admin/SiteSettings"));
const DepositManagement = lazy(() => import("./pages/admin/DepositManagement"));
const F1AiRuleManagement = lazy(() => import("./pages/admin/F1AiRuleManagement"));
const TrainerSubscriberManagement = lazy(() => import("./pages/admin/TrainerSubscriberManagement"));
const GymManagement = lazy(() => import("./pages/admin/GymManagement"));
const TrainerCheckinHistory = lazy(() => import("./pages/trainer/TrainerCheckinHistory"));
const TrainingSchedule = lazy(() => import("./pages/trainer/TrainingSchedule"));
const WorkoutPlan = lazy(() => import("./pages/trainer/WorkoutPlan"));
const WorkoutPlanDetail = lazy(() => import("./pages/trainer/WorkoutPlanDetail"));
const TdeeCalculator = lazy(() => import("./pages/TdeeCalculator/TdeeCalculator"));
const MealPlan = lazy(() => import("./pages/MealPlan/MealPlan"));
const MealScan = lazy(() => import("./pages/MealScan/MealScan"));
const BookTraining = lazy(() => import("./pages/customer/BookTraining"));
const RegisterPage = lazy(() => import("./pages/RegisterPage/RegisterPage"));
const Club = lazy(() => import("./pages/Club"));
const ExercisesPage = lazy(() => import("./pages/ExercisesPage/ExercisesPage"));
const ExerciseDetailPage = lazy(() =>
  import("./pages/ExercisesPage/ExerciseDetailPage"),
);
const F1Customers = lazy(() => import("./pages/F1CustomersPage/F1Customers"));
const CustomerStories = lazy(() => import("./pages/CustomerStories"));
const CustomerStoryDetail = lazy(() => import("./pages/CustomerStoryDetail"));
const TrainerProfile = lazy(() => import("./pages/TrainerProfile"));
const MyWallet = lazy(() => import("./pages/wallet/MyWallet"));
const OnlineCoaching = lazy(() => import("./pages/customer/OnlineCoaching"));
const TrainerCoaching = lazy(() => import("./pages/trainer/TrainerCoaching"));
const AccountPage = lazy(() => import("./pages/account/AccountPage"));
const ContractManagement = lazy(() => import("./pages/admin/ContractManagement"));
const ContractSign = lazy(() => import("./pages/ContractSign"));
const Blog = lazy(() => import("./pages/Blog"));
const BlogDetail = lazy(() => import("./pages/BlogDetail"));
const BlogManagement = lazy(() => import("./pages/admin/BlogManagement"));
const KnowledgeBase = lazy(() => import("./pages/admin/KnowledgeBase"));
const RecipeExplorer = lazy(() => import("./pages/RecipeExplorer/RecipeExplorer"));
const RecipeDetail = lazy(() => import("./pages/RecipeExplorer/RecipeDetail"));
const RecipeManagement = lazy(() => import("./pages/admin/RecipeManagement"));
const TodayDashboard = lazy(() => import("./pages/today-dashboard/TodayDashboard"));
const TodayDashboardIndex = lazy(() => import("./pages/today-dashboard/TodayDashboardIndex"));
const CustomerDashboardLayout = lazy(() => import("./layouts/CustomerDashboardLayout"));
const TodayDashboardDayLayout = lazy(() => import("./pages/today-dashboard/TodayDashboardDayLayout"));
const TodayTraining = lazy(() => import("./pages/today-dashboard/TodayTraining"));
const TodayNutrition = lazy(() => import("./pages/today-dashboard/TodayNutrition"));
const TodayJournal = lazy(() => import("./pages/today-dashboard/TodayJournal"));
const LegacyDashboardRedirect = lazy(() => import("./pages/today-dashboard/LegacyDashboardRedirect"));
const ProgressPage = lazy(() => import("./pages/progress/ProgressPage"));
const SelfAssessmentPage = lazy(() => import("./pages/self-assessment/SelfAssessmentPage"));
const NotificationsPage = lazy(() => import("./pages/notifications/NotificationsPage"));

import "./index.css";
import "./App.css";

// ================= APP CONTENT =================
function AppContent() {
  const navigate = useNavigate();
  const skipIntro = import.meta.env.VITE_E2E === "true";
  const [showIntro, setShowIntro] = useState(
    () => !skipIntro && !sessionStorage.getItem("introDone"),
  );
  const [loadApp, setLoadApp] = useState(
    () => skipIntro || sessionStorage.getItem("introDone") === "true",
  );

  const handleIntroComplete = useCallback(() => {
    setShowIntro(false);
    setLoadApp(true);
    sessionStorage.setItem("introDone", "true");
    window.isIntroDone = true;
    window.dispatchEvent(new Event("introComplete"));
  }, []);

  // Set window.isIntroDone when intro is done
  useEffect(() => {
    if (!showIntro) {
      window.isIntroDone = true;
    }
  }, [showIntro]);

  useEffect(() => {
    if (!showIntro) return;
    // Delay mounting Routes to prevent JS parsing/rendering from blocking the GSAP animation (stuttering)
    const timer = setTimeout(() => {
      setLoadApp(true);
    }, 1200);
    return () => clearTimeout(timer);
  }, [showIntro]);

  useEffect(() => {
    setNavigate(navigate);
  }, [navigate]);

  return (
    <>
      {showIntro && (
        <GlobalLoading onComplete={handleIntroComplete} />
      )}
      {loadApp && (
        <Suspense fallback={<GlobalLoading />}>
        <Routes>
        {/* USER ROUTES */}
        <Route element={<MainLayout />}>
          <Route path="/" element={<Home />} />
          <Route path="/ket-qua-khach-hang" element={<CustomerStories />} />
          <Route
            path="/ket-qua-khach-hang/:slug"
            element={<CustomerStoryDetail />}
          />
          <Route
            path="/huan-luyen-vien/:slug"
            element={<TrainerProfile />}
          />
          <Route path="/quet-mon-an" element={<MealScan />} />
          <Route path="/quyen-rieng-tu" element={<PrivacyPage />} />
          <Route path="/xoa-tai-khoan" element={<AccountDeletionPage />} />
        </Route>

        <Route path="/login" element={<Login />} />
        <Route path="/login-success" element={<LoginSuccess />} />
        <Route path="/checkin" element={<Checkin />} />
        <Route path="/my-history" element={<MyHistory />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/blog" element={<Blog />} />
        <Route path="/blog/:slug" element={<BlogDetail />} />
        <Route path="/club" element={<Club />} />
        <Route path="/exercises" element={<ExercisesPage />} />
        <Route path="/exercises/:id/:slug?" element={<ExerciseDetailPage />} />
        <Route
          path="/f1-customers"
          element={
            <F1Route>
              <F1Customers />
            </F1Route>
          }
        />
        <Route path="/wallet" element={<MyWallet />} />
        <Route path="/training-schedule" element={<TrainingSchedule />} />
        <Route path="/workout-plans" element={<WorkoutPlan />} />
        <Route path="/workout-plans/:id" element={<WorkoutPlanDetail />} />
        <Route path="/online-coaching" element={<OnlineCoaching />} />
        <Route path="/account" element={<AccountPage />} />
        <Route
          path="/dashboard"
          element={
            <AuthenticatedRoute>
              <TodayPlatformRoute>
                <CustomerDashboardLayout />
              </TodayPlatformRoute>
            </AuthenticatedRoute>
          }
        >
          <Route index element={<TodayDashboardIndex />} />
          <Route path="today" element={<TodayDashboardIndex />} />
          <Route path="today/:dateKey" element={<TodayDashboardDayLayout />}>
            <Route index element={<TodayDashboard />} />
            <Route path="training" element={<TodayTraining />} />
            <Route path="nutrition" element={<TodayNutrition />} />
            <Route path="journal" element={<TodayJournal />} />
          </Route>
          <Route path="progress" element={<ProgressPage embedded />} />
          <Route path="self-assessment" element={<SelfAssessmentPage />} />
        </Route>
        <Route
          path="/today"
          element={
            <AuthenticatedRoute>
              <TodayPlatformRoute>
                <TodayDashboardIndex />
              </TodayPlatformRoute>
            </AuthenticatedRoute>
          }
        />
        <Route
          path="/today/:dateKey"
          element={
            <AuthenticatedRoute>
              <TodayPlatformRoute>
                <LegacyDashboardRedirect />
              </TodayPlatformRoute>
            </AuthenticatedRoute>
          }
        />
        <Route
          path="/progress"
          element={
            <AuthenticatedRoute>
              <TodayPlatformRoute>
                <LegacyDashboardRedirect destination="progress" />
              </TodayPlatformRoute>
            </AuthenticatedRoute>
          }
        />
        <Route
          path="/notifications"
          element={
            <AuthenticatedRoute>
              <TodayPlatformRoute>
                <NotificationsPage />
              </TodayPlatformRoute>
            </AuthenticatedRoute>
          }
        />
        <Route path="/contracts/:id" element={<ContractSign />} />

        {/* TDEE Calculator */}
        <Route path="/tdee-calculator" element={<TdeeCalculator />} />

        {/* Suggested Mealplan */}
        <Route path="/mealplan" element={<MealPlan />} />

        {/* Recipe Explorer */}
        <Route path="/cong-thuc-nau-an" element={<RecipeExplorer />} />
        <Route path="/cong-thuc-nau-an/:slug" element={<RecipeDetail />} />

        {/* Customer Booking */}
        <Route path="/book-training" element={<BookTraining />} />

        {/* TRAINER LOGIN — ẩn: trainer giờ login bằng Google bình thường */}

        {/* TRAINER PANEL */}
        <Route
          path="/trainer"
          element={
            <AdminRoute>
              <TrainerLayout />
            </AdminRoute>
          }
        >
          <Route index element={<TrainerDashboard />} />
          <Route path="clients/:clientId" element={<TrainerClientWorkspace />} />
          <Route
            path="health"
            element={
              <TodayPlatformRoute fallback="/trainer">
                <TrainerDashboard />
              </TodayPlatformRoute>
            }
          />
          <Route
            path="health/clients/:clientId"
            element={
              <TodayPlatformRoute fallback="/trainer">
                <TrainerClientWorkspace />
              </TodayPlatformRoute>
            }
          />
          <Route path="checkin" element={<Checkin embedded />} />
          <Route path="coaching" element={<TrainerCoaching embedded />} />
          <Route path="schedule" element={<TrainingSchedule embedded />} />
          <Route path="workout-plans" element={<WorkoutPlan embedded />} />
          <Route
            path="workout-plans/:id"
            element={<WorkoutPlanDetail embedded />}
          />
          <Route path="orders" element={<Orders embedded />} />
          <Route path="contracts" element={<ContractManagement />} />
          <Route path="checkin-history" element={<TrainerCheckinHistory />} />
          <Route path="practice-center" element={<PracticeCenter />} />
        </Route>


        {/* ADMIN PANEL */}
        <Route
          path="/admin"
          element={
            <AdminRoute>
              <AdminLayout />
            </AdminRoute>
          }
        >
          <Route index element={<Navigate to="users" replace />} />
          <Route path="orders" element={<Orders />} />
          <Route path="dashboard" element={<CheckinHistory />} />
          {/* Ẩn: trainer giờ dựa trên subscription, không tạo thủ công */}

          <Route path="trainer-subscribers" element={<TrainerSubscriberManagement />} />
          <Route path="users" element={<UserManagement />} />
          <Route path="contact-messages" element={<ContactMessages />} />
          <Route path="foods" element={<FoodManagement />} />
          <Route path="bookings" element={<BookingManagement />} />
          <Route path="pricing" element={<PricingManagement />} />
          <Route path="pricing-gifts" element={<Navigate to="/admin/pricing" replace />} />
          <Route path="seo-analytics" element={<SeoAnalyticsPage />} />
          <Route path="service-access-policies" element={<ServiceAccessPoliciesPage />} />
          <Route path="trainer-coordination" element={<TrainerCoordinationPage />} />
          <Route path="practice-center" element={<PracticeCenter />} />
          <Route path="skill-radar" element={<SkillRadarPage />} />
          <Route path="exercises" element={<ExerciseManagement />} />
          <Route path="f1-ai-rules" element={<F1AiRuleManagement />} />
          <Route path="trainers" element={<TrainerManagement />} />
          <Route path="trainers/:id/profile" element={<TrainerProfileEditor />} />
          <Route path="customer-stories" element={<CustomerStoryManagement />} />
          <Route path="site-settings" element={<SiteSettings />} />
          <Route path="gyms" element={<GymManagement />} />
          <Route path="deposits" element={<DepositManagement />} />
          <Route path="contracts" element={<ContractManagement />} />
          <Route path="blog" element={<BlogManagement />} />
          <Route path="knowledge-base" element={<KnowledgeBase />} />
          <Route path="recipes" element={<RecipeManagement />} />
          <Route
            path="exercise-suggestions"
            element={<ExerciseSuggestionsManagement />}
          />
        </Route>

        {/* 404 CATCH-ALL */}
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
      )}
      <ToastContainer
        className="app-toast-container"
        position="top-right"
        autoClose={5000}
        newestOnTop
        limit={4}
        closeOnClick
        pauseOnFocusLoss
        pauseOnHover
        theme="colored"
      />
      <DeferredChatPanel />
      <WebVitalsReporter />
    </>
  );
}

// ================= ROOT APP =================
function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AnalyticsPageViewTracker />
        <AppContent />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
