import { useEffect, useRef, useState } from 'react';
import { EventBus } from './core/EventBus';
import { Game } from './core/Game';
import {
  DEFAULT_SETTINGS,
  DamageNumberEvent,
  GameSettings,
  HUDState,
  PersistentSaveData,
  TestFacilityHUDState,
} from './core/GameState';
import { ShopCatalogItem } from './economy/ShopManager';
import { ConnectedControllerInfo, InputDeviceMode } from './input/InputTypes';
import { GameOverModal } from './ui/GameOverModal';
import { HUD } from './ui/HUD';
import { MainMenu } from './ui/MainMenu';
import { PauseMenu } from './ui/PauseMenu';
import { SettingsMenu } from './ui/SettingsMenu';
import { ShopUI } from './ui/ShopUI';
import { TestFacilityPanel } from './ui/TestFacilityPanel';

const DISCONNECTED_INFO: ConnectedControllerInfo = {
  connected: false,
  index: -1,
  id: '',
  name: 'No Controller Connected',
  mapping: 'none',
  vibrationSupported: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const gameRef = useRef<Game | null>(null);

  const [eventBus, setEventBus] = useState<EventBus | null>(null);
  const [hud, setHud] = useState<HUDState | null>(null);
  const [testFacility, setTestFacility] = useState<TestFacilityHUDState | null>(null);
  const [settings, setSettings] = useState<GameSettings>(DEFAULT_SETTINGS);
  const [saveData, setSaveData] = useState<PersistentSaveData | null>(null);
  const [shopItems, setShopItems] = useState<ShopCatalogItem[]>([]);
  const [showSettings, setShowSettings] = useState(false);
  const [damageNumbers, setDamageNumbers] = useState<DamageNumberEvent[]>([]);
  const [inputMode, setInputMode] = useState<InputDeviceMode>('keyboard_mouse');
  const [controllerInfo, setControllerInfo] =
    useState<ConnectedControllerInfo>(DISCONNECTED_INFO);
  const nextDamageIdRef = useRef(1);

  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const game = new Game(mount);
    gameRef.current = game;
    setEventBus(game.events);
    setSettings(game.getSettings());
    setSaveData({ ...game.saveSystem.getData() });
    setInputMode(game.input.getDeviceMode());
    setControllerInfo(game.input.getControllerInfo());

    const unsubTest = game.events.on('test:state', (payload) => setTestFacility(payload));

    const unsubHud = game.events.on('hud:update', (payload) => {
      const nextHud = payload as HUDState;
      setHud(nextHud);
      setInputMode(nextHud.inputMode);
      setControllerInfo(nextHud.controllerInfo);
      if (nextHud.phase === 'shop') {
        setShopItems(game.getShopCatalog());
      }
      if (nextHud.phase === 'menu' || nextHud.phase === 'gameover') {
        setSaveData({ ...game.saveSystem.getData() });
      }
    });

    const unsubDevice = game.events.on('input:device', (mode) => {
      setInputMode(mode);
    });

    const unsubCtrl = game.events.on('input:controller', (info) => {
      setControllerInfo(info);
    });

    const unsubDamage = game.events.on('damage:number', (ev) => {
      if (!game.getSettings().damageNumbers) return;
      const screen = game.projectWorldToScreen(ev.worldX, ev.worldY, ev.worldZ);
      if (!screen) return;

      const id = nextDamageIdRef.current++;
      const entry: DamageNumberEvent = {
        id,
        x: screen.x + (Math.random() - 0.5) * 18,
        y: screen.y - 8,
        amount: ev.amount,
        isCrit: ev.isCrit,
        isPlayerHit: ev.isPlayerHit,
      };
      setDamageNumbers((prev) => [...prev.slice(-14), entry]);
      window.setTimeout(() => {
        setDamageNumbers((prev) => prev.filter((item) => item.id !== id));
      }, 580);
    });

    game.init();

    return () => {
      unsubHud();
      unsubTest();
      unsubDevice();
      unsubCtrl();
      unsubDamage();
      game.dispose();
      gameRef.current = null;
      setEventBus(null);
    };
  }, []);

  useEffect(() => {
    gameRef.current?.setUIModalOpen(showSettings);
  }, [showSettings]);

  const handlePlay = () => {
    setShowSettings(false);
    gameRef.current?.startNewGame();
  };

  const handleTestFacility = () => {
    setShowSettings(false);
    gameRef.current?.startTestLevel();
  };

  const handleUpdateSettings = (partial: Partial<GameSettings>) => {
    if (!gameRef.current) return;
    const updated = gameRef.current.updateSettings(partial);
    setSettings(updated);
  };

  const handlePurchase = (itemId: string) => {
    if (!gameRef.current) return;
    gameRef.current.purchaseShopItem(itemId);
    setShopItems(gameRef.current.getShopCatalog());
  };

  const phase = hud?.phase ?? 'menu';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-zinc-950">
      {/* Dedicated WebGL Mount Container (never re-rendered by HUD state) */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {phase === 'menu' && saveData && (
        <MainMenu
          saveData={saveData}
          events={eventBus}
          inputMode={inputMode}
          controllerInfo={controllerInfo}
          bindings={settings.controller.bindings}
          disabled={showSettings}
          onPlay={handlePlay}
          onTestFacility={handleTestFacility}
          onOpenSettings={() => setShowSettings(true)}
        />
      )}

      {hud && (phase === 'playing' || phase === 'testing' || phase === 'shop' || phase === 'paused') && (
        <HUD
          hud={hud}
          bindings={settings.controller.bindings}
          damageNumbers={damageNumbers}
          onSwitchWeapon={(id) => gameRef.current?.switchWeapon(id)}
          onPause={() => gameRef.current?.pauseGame()}
          onReload={() => gameRef.current?.weapons.startReload()}
        />
      )}

      {hud && phase === 'testing' && testFacility && (
        <TestFacilityPanel
          state={testFacility}
          events={eventBus}
          inputMode={inputMode}
          onSelectRoom={(index) => gameRef.current?.selectTestRoom(index)}
          onSpawn={() => gameRef.current?.spawnTestSpecimen()}
          onDownload={() => gameRef.current?.downloadTestLog()}
          onExit={() => gameRef.current?.returnToMainMenu()}
        />
      )}

      {hud && phase === 'shop' && (
        <ShopUI
          hud={hud}
          items={shopItems}
          events={eventBus}
          bindings={settings.controller.bindings}
          disabled={showSettings}
          onPurchase={handlePurchase}
          onStartNextWave={() => gameRef.current?.startNextWaveFromShop()}
        />
      )}

      {phase === 'paused' && (
        <PauseMenu
          events={eventBus}
          inputMode={inputMode}
          bindings={settings.controller.bindings}
          disabled={showSettings}
          onResume={() => gameRef.current?.resumeGame()}
          onOpenSettings={() => setShowSettings(true)}
          onRestart={handlePlay}
          onMainMenu={() => {
            setShowSettings(false);
            gameRef.current?.returnToMainMenu();
          }}
        />
      )}

      {hud && phase === 'gameover' && (
        <GameOverModal
          hud={hud}
          events={eventBus}
          bindings={settings.controller.bindings}
          onRetry={handlePlay}
          onMainMenu={() => gameRef.current?.returnToMainMenu()}
        />
      )}

      {showSettings && (
        <SettingsMenu
          settings={settings}
          events={eventBus}
          inputMode={inputMode}
          controllerInfo={controllerInfo}
          onSetCaptureMode={(cap) => gameRef.current?.input.setCaptureMode(cap)}
          onTestVibration={() => gameRef.current?.input.vibrate(0.6, 0.85, 220)}
          onChange={handleUpdateSettings}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
