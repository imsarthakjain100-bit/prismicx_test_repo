import {
    Controller,
    Get,
    Post,
    Put,
    Delete,
    Body,
    Param,
    Query,
    Req,
    HttpException,
    HttpStatus,
    Logger,
} from '@nestjs/common';
import { WorkflowStorageService } from './workflow-storage';
import { OrchestratorService } from './orchestrator.service';
import { CompiledWorkflow, TriggerSource } from './types';

/**
 * DTOs for workflow operations
 */
interface CreateWorkflowDto {
    name: string;
    tenantId: string;
    compiled_nodes: CompiledWorkflow['compiled_nodes'];
    compiled_edges: CompiledWorkflow['compiled_edges'];
    execution_plan: CompiledWorkflow['execution_plan'];
    metadata?: Partial<CompiledWorkflow['metadata']>;
}

interface UpdateWorkflowDto {
    name?: string;
    compiled_nodes?: CompiledWorkflow['compiled_nodes'];
    compiled_edges?: CompiledWorkflow['compiled_edges'];
    execution_plan?: CompiledWorkflow['execution_plan'];
    metadata?: Partial<CompiledWorkflow['metadata']>;
}

interface ExecuteWorkflowDto {
    triggerData?: Record<string, unknown>;
    triggerType?: string;
}

interface WorkflowListQuery {
    tenantId: string;
    limit?: number;
}

/**
 * Workflow Controller
 * 
 * RESTful API for workflow management.
 * Provides CRUD operations for compiled workflows.
 * 
 * Base path: /api/workflows
 */
@Controller('workflows')
export class WorkflowController {
    private readonly logger = new Logger(WorkflowController.name);

    constructor(
        private readonly storage: WorkflowStorageService,
        private readonly orchestrator: OrchestratorService,
    ) { }

    // ============================================================================
    // CRUD OPERATIONS
    // ============================================================================

    /**
     * Create a new workflow
     * POST /api/workflows
     */
    @Post()
    async create(@Body() dto: CreateWorkflowDto, @Req() req: any) {
        const createdBy = req.user?.uid || req.user?.email || 'api';
        this.logger.log(`Creating workflow: ${dto.name} (by ${createdBy})`);

        const workflow: CompiledWorkflow = {
            id: '', // Will be generated
            name: dto.name,
            version: 1,
            tenantId: dto.tenantId,
            compiled_nodes: dto.compiled_nodes,
            compiled_edges: dto.compiled_edges,
            execution_plan: dto.execution_plan,
            metadata: {
                createdAt: new Date(),
                updatedAt: new Date(),
                createdBy,
                ...dto.metadata,
            },
        };

        const saved = await this.storage.save(workflow);

        return {
            success: true,
            workflow: {
                id: saved.id,
                name: saved.name,
                version: saved.version,
                tenantId: saved.tenantId,
            },
        };
    }

    /**
     * Get a workflow by ID
     * GET /api/workflows/:id
     */
    @Get(':id')
    async findOne(@Param('id') id: string) {
        const workflow = await this.storage.get(id);

        if (!workflow) {
            throw new HttpException('Workflow not found', HttpStatus.NOT_FOUND);
        }

        return { workflow };
    }

    /**
     * List workflows for a tenant
     * GET /api/workflows?tenantId=xxx&limit=50
     */
    @Get()
    async findAll(@Query() query: WorkflowListQuery) {
        if (!query.tenantId) {
            throw new HttpException('tenantId is required', HttpStatus.BAD_REQUEST);
        }

        const workflows = await this.storage.listByTenant(
            query.tenantId,
            query.limit ? parseInt(String(query.limit), 10) : 50,
        );

        return {
            workflows: workflows.map(w => ({
                id: w.id,
                name: w.name,
                version: w.version,
                tenantId: w.tenantId,
                nodeCount: w.compiled_nodes.length,
                metadata: w.metadata,
            })),
            total: workflows.length,
        };
    }

    /**
     * Update a workflow (creates new version)
     * PUT /api/workflows/:id
     */
    @Put(':id')
    async update(@Param('id') id: string, @Body() dto: UpdateWorkflowDto) {
        const existing = await this.storage.get(id);

        if (!existing) {
            throw new HttpException('Workflow not found', HttpStatus.NOT_FOUND);
        }

        this.logger.log(`Updating workflow: ${id} (v${existing.version} -> v${existing.version + 1})`);

        const updates: Partial<CompiledWorkflow> = {};
        if (dto.name) updates.name = dto.name;
        if (dto.compiled_nodes) updates.compiled_nodes = dto.compiled_nodes;
        if (dto.compiled_edges) updates.compiled_edges = dto.compiled_edges;
        if (dto.execution_plan) updates.execution_plan = dto.execution_plan;
        if (dto.metadata) {
            updates.metadata = {
                ...existing.metadata,
                ...dto.metadata,
                updatedAt: new Date(),
            };
        }

        const updated = await this.storage.createVersion(id, updates);

        if (!updated) {
            throw new HttpException('Failed to update workflow', HttpStatus.INTERNAL_SERVER_ERROR);
        }

        return {
            success: true,
            workflow: {
                id: updated.id,
                name: updated.name,
                version: updated.version,
            },
        };
    }

    /**
     * Delete a workflow
     * DELETE /api/workflows/:id
     */
    @Delete(':id')
    async remove(@Param('id') id: string) {
        const existing = await this.storage.get(id);

        if (!existing) {
            throw new HttpException('Workflow not found', HttpStatus.NOT_FOUND);
        }

        this.logger.log(`Deleting workflow: ${id}`);

        const deleted = await this.storage.delete(id);

        return {
            success: deleted,
            message: deleted ? 'Workflow deleted' : 'Failed to delete workflow',
        };
    }

    // ============================================================================
    // EXECUTION OPERATIONS
    // ============================================================================

    /**
     * Execute a workflow
     * POST /api/workflows/:id/execute
     */
    @Post(':id/execute')
    async execute(@Param('id') id: string, @Body() dto: ExecuteWorkflowDto) {
        const workflow = await this.storage.get(id);

        if (!workflow) {
            throw new HttpException('Workflow not found', HttpStatus.NOT_FOUND);
        }

        this.logger.log(`Executing workflow: ${id}`);

        const triggerSource: TriggerSource = {
            type: (dto.triggerType as TriggerSource['type']) || 'manual',
            metadata: { source: 'api', workflowId: id },
        };

        const run = await this.orchestrator.executeWorkflow(
            workflow,
            triggerSource,
            dto.triggerData || {},
        );

        return {
            success: true,
            runId: run.id,
            status: run.status,
            startedAt: run.startedAt,
        };
    }

    /**
     * Get workflow execution runs
     * GET /api/workflows/:id/runs?limit=10
     */
    @Get(':id/runs')
    async getRuns(@Param('id') id: string, @Query('limit') limit?: string) {
        // Note: This would need to be added to WorkflowStorageService
        // For now, return placeholder
        return {
            workflowId: id,
            runs: [],
            message: 'Run history requires getRunsByWorkflowId implementation',
        };
    }
}
