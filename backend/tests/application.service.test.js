
import { describe, it, expect, vi, beforeEach } from "vitest";

const {
    mockFindFirst,
    mockUpdate,
    mockCreate,
    mockAppCreate,
    mockTransaction,
    mockNotify,
    mockUpload,
    mockDestroy,
    mockSyncResume,
    mockRemoveResumeDocs
} =
    vi.hoisted(() => ({
        mockFindFirst: vi.fn(),
        mockUpdate: vi.fn(),
        mockCreate: vi.fn(),
        mockAppCreate: vi.fn(),
        mockTransaction: vi.fn(),
        mockNotify: vi.fn(),
        mockUpload: vi.fn(),
        mockDestroy: vi.fn(),
        mockSyncResume: vi.fn(),
        mockRemoveResumeDocs: vi.fn()
    }));

vi.mock("../src/config/prisma.js", () => ({
    default: {
        application: {
            findFirst: mockFindFirst,
            create: mockAppCreate,
            update: mockUpdate
        },
        statusHistory: {
            create: mockCreate
        },
        $transaction: mockTransaction
    }
}));

vi.mock("../src/modules/notification/notification.helper.js", () => ({
    default: mockNotify
}));

vi.mock("../src/utils/upload.js", () => ({
    default: mockUpload
}));

vi.mock("../src/config/cloudinary.js", () => ({
    default: {
        uploader: {
            destroy: mockDestroy
        }
    }
}));

vi.mock("../src/modules/knowledge/knowledge.service.js", () => ({
    syncApplicationResumeToKnowledge: mockSyncResume,
    removeApplicationResumeDocuments: mockRemoveResumeDocs
}));

import {
    createApplicationService,
    deleteApplicationService,
    updateStatusApplicationService
} from "../src/modules/application/application.service.js";

describe("updateStatusApplicationService", () => {
    beforeEach(() => {
        vi.clearAllMocks();
    });

    it("không cập nhật nếu trạng thái mới giống trạng thái hiện tại", async () => {
        const existingApplication = {
            application_id: 1,
            user_id: 10,
            status: "INTERVIEW",
            is_deleted: false
        };

        mockFindFirst.mockResolvedValue(existingApplication);

        const result = await updateStatusApplicationService(
            1,
            10,
            { status: "INTERVIEW" }
        );

        expect(result).toEqual(existingApplication);
        expect(mockFindFirst).toHaveBeenCalledOnce();
        expect(mockUpdate).not.toHaveBeenCalled();
        expect(mockTransaction).not.toHaveBeenCalled();
        expect(mockNotify).not.toHaveBeenCalled();
    });

    it("cập nhật status và tạo lịch sử khi status thay đổi", async () => {
        const existingApplication = {
            application_id: 1,
            user_id: 10,
            status: "APPLIED",
            is_deleted: false
        };

        const updatedApplication = {
            ...existingApplication,
            status: "INTERVIEW"
        };

        mockFindFirst.mockResolvedValue(existingApplication);

        mockTransaction.mockImplementation(async (callback) => {
            const tx = {
                application: {
                    update: mockUpdate
                },
                statusHistory: {
                    create: mockCreate
                }
            };

            return callback(tx);
        });

        mockUpdate.mockResolvedValue(updatedApplication);
        mockCreate.mockResolvedValue({});

        const result = await updateStatusApplicationService(
            1,
            10,
            { status: "INTERVIEW" }
        );

        expect(result).toEqual(updatedApplication);

        expect(mockUpdate).toHaveBeenCalledWith({
            where: { application_id: 1 },
            data: {
                status: "INTERVIEW",
                last_status_changed_at: expect.any(Date)
            }
        });

        expect(mockCreate).toHaveBeenCalledWith({
            data: {
                application_id: 1,
                old_status: "APPLIED",
                new_status: "INTERVIEW"
            }
        });

        expect(mockNotify).toHaveBeenCalledWith({
            application_id: 1,
            user_id: 10,
            type: "INTERVIEW"
        });
    });

    it("tự động đồng bộ CV sang RAG khi tạo Application kèm file PDF", async () => {
        const fakeFile = {
            buffer: Buffer.from("%PDF-1.4"),
            originalname: "cv.pdf"
        };
        const createdApp = {
            application_id: 20,
            user_id: 10,
            company_name: "Shopee",
            position: "Backend Intern",
            resume_url: "https://res.cloudinary.com/demo/cv.pdf",
            resume_public_id: "cv_123"
        };

        mockUpload.mockResolvedValue({
            secure_url: "https://res.cloudinary.com/demo/cv.pdf",
            public_id: "cv_123"
        });
        mockAppCreate.mockResolvedValue(createdApp);
        mockSyncResume.mockResolvedValue({ document_id: 99 });

        const result = await createApplicationService(
            10,
            {
                company_name: "Shopee",
                position: "Backend Intern",
                apply_date: new Date("2026-12-20")
            },
            fakeFile
        );

        expect(result).toEqual(createdApp);
        expect(mockSyncResume).toHaveBeenCalledWith({
            user_id: 10,
            application: createdApp,
            file: fakeFile
        });
    });

    it("xóa tài liệu CV RAG tương ứng khi xóa Application", async () => {
        mockFindFirst.mockResolvedValue({
            application_id: 20,
            user_id: 10,
            resume_url: "https://res.cloudinary.com/demo/cv.pdf",
            resume_public_id: "cv_123",
            is_deleted: false
        });
        mockDestroy.mockResolvedValue({});
        mockRemoveResumeDocs.mockResolvedValue(undefined);
        mockUpdate.mockResolvedValue({ application_id: 20, is_deleted: true });

        await deleteApplicationService(20, 10);

        expect(mockRemoveResumeDocs).toHaveBeenCalledWith({
            user_id: 10,
            application_id: 20,
            previousResumeUrl: "https://res.cloudinary.com/demo/cv.pdf"
        });
    });
});
