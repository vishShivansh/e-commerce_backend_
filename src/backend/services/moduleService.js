const TenantModule = require('../models/TenantModule');
const MODULE_DEFINITIONS = require('../config/modules');

class ModuleService {
  /**
   * Initialize default modules for new tenant
   */
  async initializeTenantModules(tenantId, plan = 'free') {
    try {
      const modulesToEnable = Object.values(MODULE_DEFINITIONS).filter(
        module => module.defaultEnabled && 
        this.isPlanSufficient(plan, module.requiredPlan)
      );
      
      const tenantModules = modulesToEnable.map(module => ({
        tenantId,
        moduleCode: module.code,
        enabled: true,
        enabledAt: new Date(),
        config: {},
        limits: {}
      }));
      
      if (tenantModules.length > 0) {
        await TenantModule.insertMany(tenantModules);
      }
      
      return tenantModules;
    } catch (error) {
      console.error('Error initializing tenant modules:', error);
      throw error;
    }
  }
  
  /**
   * Update modules when tenant plan changes
   */
  async updateModulesForPlan(tenantId, newPlan) {
    try {
      const allModules = Object.values(MODULE_DEFINITIONS);
      const tenantModules = await TenantModule.find({ tenantId });
      
      for (const module of allModules) {
        const canEnable = this.isPlanSufficient(newPlan, module.requiredPlan);
        const tenantModule = tenantModules.find(tm => tm.moduleCode === module.code);
        
        if (canEnable && module.defaultEnabled && !tenantModule) {
          // Enable default modules for new plan
          await TenantModule.create({
            tenantId,
            moduleCode: module.code,
            enabled: true,
            enabledAt: new Date()
          });
        } else if (!canEnable && tenantModule?.enabled) {
          // Disable modules not available in downgraded plan
          await TenantModule.updateOne(
            { _id: tenantModule._id },
            { enabled: false, disabledAt: new Date() }
          );
        }
      }
    } catch (error) {
      console.error('Error updating modules for plan:', error);
      throw error;
    }
  }
  
  /**
   * Check if current plan is sufficient for required plan
   */
  isPlanSufficient(currentPlan, requiredPlan) {
    const hierarchy = { 
      'free': 0, 
      'basic': 1, 
      'pro': 2, 
      'enterprise': 3 
    };
    
    const currentLevel = hierarchy[currentPlan] || 0;
    const requiredLevel = hierarchy[requiredPlan] || 0;
    
    return currentLevel >= requiredLevel;
  }
}

module.exports = new ModuleService();

