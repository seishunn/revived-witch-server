local cBaseText = BeanManager.GetTableByName("scene.cbasetext")
local CHomeNpcCfgTable = BeanManager.GetTableByName("dialog.chomenpcconfig")
local GlobalCameras = CS.PixelNeko.P1.Common.GlobalCameras
local TransformStaticFunctions = CS.PixelNeko.Lua.TransformStaticFunctions
local AnimatorStaticFunctions = CS.PixelNeko.Lua.AnimatorStaticFunctions
local SceneRef = require("logic.scene.scenerefs.sceneref")
local PrefabLoader = CS.PixelNeko.Assets.PrefabLoader

-- [SLeepRW] Halloween Carnival (баннер 125): тыквы в лобби. В оригинале они были частью самой сцены лобби
-- на время события, в файлах игры 0.2.2 их уже нет. Ставим префабы из sceneobjects/base.prefabs
-- по местам со скриншота оригинала. {префаб, x, y, z, масштаб} — мировые координаты сцены Base_First.
local HalloweenBanner = 125
local HalloweenDecor = {
    -- на чашах с огнём: у ворот «Adventure» и по сторонам лестницы
    {"Base_Halloween_03", 0.64, 1.50, -2.00, 0.63},
    {"Base_Halloween_03", 1.92, 1.50, -2.00, 0.63},
    {"Base_Halloween_03", 3.22, 1.13, -4.50, 0.76},
    {"Base_Halloween_03", -0.69, 1.13, -4.50, 0.76},
    -- справа от фонтана: на перилах лестницы и у канделябра
    {"Base_Halloween_03", 9.56, 2.01, -0.50, 0.41},
    {"Base_Halloween_03", 10.30, 1.97, -0.50, 0.41},
    {"Base_Halloween_03", 11.02, 1.70, -0.50, 0.41},
    {"Base_Halloween_03", 9.77, 1.09, -0.50, 0.60},
}

---@class BaseSceneRef : SceneRef
local BaseSceneRef = class("BaseSceneRef", SceneRef)

BaseSceneRef.CharType = {Guide001 = 1, Guide013 = 2}

function BaseSceneRef:GetSceneControllerName()
	return "logic.scene.base.basescenecontroller"
end

function BaseSceneRef:Init()
	local transform = self._rootGameObject.transform
	self._cinemachinesGameObject = transform:Find("Cinemachines").gameObject
    self._cinemachineStart = transform:Find("Cinemachines/Start").gameObject
    self._cinemachiesAnimator = self._cinemachinesGameObject:GetComponent("Animator")
    -- self._camera = transform:Find("Main Camera").gameObject
	self._camera = GlobalCameras.GetCamera("Main")
	self._cameraTransform = self._camera.transform
    self._cameraAnimator = self._camera.gameObject:GetComponent("Animator")
	self._story = TransformStaticFunctions.GetChild(self._rootGameObject, "Story")
	self._advantureGuideEffectTransform = TransformStaticFunctions.GetChild(self._rootGameObject, "InteractableObjs/base_gate/Effect").transform
	self._tenKeepDrawGuideEffectTransform = TransformStaticFunctions.GetChild(self._rootGameObject, "InteractableObjs/base_soulfountain/Effect").transform
	self._base_quest = TransformStaticFunctions.GetChild(self._rootGameObject, "InteractableObjs/base_quest")
	self._base_gate = TransformStaticFunctions.GetChild(self._rootGameObject, "InteractableObjs/base_gate")
	self._char_001forbase = TransformStaticFunctions.GetChild(self._rootGameObject, "InteractableObjs/Char")
	self._char_Point = TransformStaticFunctions.GetChild(self._rootGameObject, "InteractableObjs/Char/CharPoint")
	self._char_001forbase_head_bubble = TransformStaticFunctions.GetChild(self._rootGameObject, "InteractableObjs/Char/EmojiPoint")
	self._char_013forbase = TransformStaticFunctions.GetChild(self._rootGameObject, CHomeNpcCfgTable:GetRecorder(BaseSceneRef.CharType.Guide013).path)
	self._sceneTextGameObjectTable = {}
	self._sceneUICamera = TransformStaticFunctions.GetChild(self._rootGameObject, "BaseSceneCameraGroup/Main Camera/SceneUICamera")
	self._cameraFollowPoint = TransformStaticFunctions.GetChild(self._rootGameObject, "CameraFollowPoint")

	for k, v in ipairs(cBaseText:GetAllIds()) do
		local record = cBaseText:GetRecorder(v)
		self._sceneTextGameObjectTable[v] = TransformStaticFunctions.GetChild(self._rootGameObject, record.sceneObject)
	end

---[[ Activity
	self._activity = {}
	self:PlaceHalloweenDecor()
	---[[ 万圣节 -- 活动过后屏蔽万圣节相关
	-- self._activity.halloween = {}
	-- self._activity.halloween.pumpkinClickObj = {}
	-- self._activity.halloween.pumpkinClickObj[1] = TransformStaticFunctions.GetChild(self._rootGameObject, "Halloween/SceneSprites/Base_HalloweenPumpkinClick_01")
	-- self._activity.halloween.pumpkinClickObj[3] = TransformStaticFunctions.GetChild(self._rootGameObject, "Halloween/SceneSprites/Base_HalloweenPumpkinClick_03")
	-- self._activity.halloween.pumpkinClickObj[2] = TransformStaticFunctions.GetChild(self._rootGameObject, "Halloween/SceneSprites/Base_HalloweenPumpkinClick_02")
	-- self._activity.halloween.pumpkinClickObj[4] = TransformStaticFunctions.GetChild(self._rootGameObject, "Halloween/SceneSprites/Base_HalloweenPumpkinClick_04")
	-- self._activity.halloween.pumpkinClickAni = {}
	-- self._activity.halloween.pumpkinClickAni[1] = AnimatorStaticFunctions.Get(self._activity.halloween.pumpkinClickObj[1])
	-- self._activity.halloween.pumpkinClickAni[3] = AnimatorStaticFunctions.Get(self._activity.halloween.pumpkinClickObj[3])
	-- self._activity.halloween.pumpkinClickAni[2] = AnimatorStaticFunctions.Get(self._activity.halloween.pumpkinClickObj[2])
	-- self._activity.halloween.pumpkinClickAni[4] = AnimatorStaticFunctions.Get(self._activity.halloween.pumpkinClickObj[4])
	--]]
--]]
end

-- function BaseSceneRef:GetCinemachine()
-- 	return self._cinemachineBrain
-- end

function BaseSceneRef:PlaceHalloweenDecor()
	local ok, open = pcall(function() return NekoData.BehaviorManager.BM_Activity:IsActivityOpenById(HalloweenBanner) end)
	if not ok or not open then return end
	local parent = TransformStaticFunctions.GetChild(self._rootGameObject, "SceneSprites")
	for _, d in ipairs(HalloweenDecor) do
		local loaded, go = pcall(PrefabLoader.LoadAndInstantiatePrefab, "sceneobjects/base.prefabs.assetbundle", d[1])
		if loaded and go then
			if parent then TransformStaticFunctions.SetParent(go.transform, parent.transform, false) end
			go.transform.position = CS.UnityEngine.Vector3(d[2], d[3], d[4])
			go.transform.localScale = CS.UnityEngine.Vector3(d[5], d[5], d[5])
		end
	end
end

function BaseSceneRef:GetCameraTransform()
	return self._cameraTransform
end

function BaseSceneRef:GetCinemachineStart()
	return self._cinemachineStart
end

function BaseSceneRef:GetCamera()
	return self._camera
end

function BaseSceneRef:GetCinemachiesAnimator()
	return self._cinemachiesAnimator
end

function BaseSceneRef:GetCameraAnimator()
	return self._cameraAnimator
end

function BaseSceneRef:GetSceneUICamera()
	return self._sceneUICamera
end

return BaseSceneRef