import { ArrowLeft, Camera, Check, ChevronDown, Minus, Plus, ScanText, Sparkles, Star, Trash2, Utensils, X } from "lucide-react";
import { useEffect, useState } from "react";
import { foodParseSchema, scaleReviewItem, toFoodItem, toReviewItems } from "../lib/ai";
import type { FoodEntry, FoodItem, MealType, Preferences, ReviewItem, SavedFood } from "../types";
import { MEALS } from "../types";

interface Props {
  open: boolean; meal: MealType; editingEntry: FoodEntry | null; savedFoods: SavedFood[]; preferences: Preferences;
  aiKey: string; onSave: (items: FoodItem[], meal: MealType, editingId?: string) => Promise<void>;
  onSaveFrequent: (item: FoodItem) => Promise<void>; onClose: () => void;
}
type Tab = "text" | "photo" | "manual" | "saved";
interface ManualDraft { name: string; quantity: string; unit: string; gramsEstimate: string; calories: string; proteinG: string; carbsG: string; fatG: string; fiberG: string; }
const emptyManual: ManualDraft = { name: "", quantity: "1", unit: "piece", gramsEstimate: "100", calories: "100", proteinG: "3", carbsG: "18", fatG: "2", fiberG: "2" };
function asFoodItem(draft: ManualDraft): ReviewItem {
  const quantity = Math.max(0.01, Number(draft.quantity) || 1);
  return { id: crypto.randomUUID(), name: draft.name.trim(), quantity, unit: draft.unit, gramsEstimate: Math.max(0, Number(draft.gramsEstimate) || 0), calories: Math.max(0, Number(draft.calories) || 0), proteinG: Math.max(0, Number(draft.proteinG) || 0), carbsG: Math.max(0, Number(draft.carbsG) || 0), fatG: Math.max(0, Number(draft.fatG) || 0), fiberG: Math.max(0, Number(draft.fiberG) || 0), confidence: "estimated", baseQuantity: quantity };
}
async function compressImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not process this image.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/webp", 0.78);
}
function ReviewCard({ item, onQuantity, onRemove, onSaveFrequent }: { item: ReviewItem; onQuantity: (quantity: number) => void; onRemove: () => void; onSaveFrequent: () => void }) {
  return <article className="review-card"><div className="review-card-top"><div><strong>{item.name}</strong><span>{item.confidence === "estimated" ? "Estimated portion" : item.confidence + " confidence"} · {Math.round(item.gramsEstimate)}g</span></div><div className="review-card-actions"><button className="tiny-icon-button" type="button" onClick={onSaveFrequent} title="Save as frequent food"><Star size={14} /></button><button className="tiny-icon-button" type="button" onClick={onRemove} aria-label="Remove item"><Trash2 size={14} /></button></div></div><div className="review-nutrients"><strong>{Math.round(item.calories)} <small>kcal</small></strong><span>P {item.proteinG.toFixed(1)}g</span><span>C {item.carbsG.toFixed(1)}g</span><span>F {item.fatG.toFixed(1)}g</span></div><div className="review-adjust"><span>Portion</span><div className="quantity-stepper"><button type="button" onClick={() => onQuantity(Math.max(0.25, Math.round((item.quantity - 0.25) * 100) / 100))}><Minus size={13} /></button><strong>{Number(item.quantity.toFixed(2))} <small>{item.unit}</small></strong><button type="button" onClick={() => onQuantity(Math.round((item.quantity + 0.25) * 100) / 100)}><Plus size={13} /></button></div></div></article>;
}
export default function NutritionSheet({ open, meal, editingEntry, savedFoods, preferences, aiKey, onSave, onSaveFrequent, onClose }: Props) {
  const [activeTab, setActiveTab] = useState<Tab>(editingEntry ? "manual" : "text");
  const [activeMeal, setActiveMeal] = useState<MealType>(meal);
  const [text, setText] = useState("");
  const [imageData, setImageData] = useState("");
  const [imageName, setImageName] = useState("");
  const [manual, setManual] = useState<ManualDraft>(emptyManual);
  const [reviewItems, setReviewItems] = useState<ReviewItem[]>([]);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [aiNotes, setAiNotes] = useState("");
  useEffect(() => {
    if (!open) return;
    setActiveMeal(meal);
    setActiveTab(editingEntry ? "manual" : "text");
    setText(""); setImageData(""); setImageName(""); setMessage(""); setAiNotes("");
    if (editingEntry) {
      const quantity = editingEntry.quantity;
      setManual({ name: editingEntry.name, quantity: String(quantity), unit: editingEntry.unit, gramsEstimate: String(editingEntry.gramsEstimate), calories: String(editingEntry.calories), proteinG: String(editingEntry.proteinG), carbsG: String(editingEntry.carbsG), fatG: String(editingEntry.fatG), fiberG: String(editingEntry.fiberG) });
      setReviewItems([{ ...editingEntry, baseQuantity: quantity }]);
    } else { setManual(emptyManual); setReviewItems([]); }
  }, [open, meal, editingEntry]);
  useEffect(() => {
    if (!open || !editingEntry || !manual.name.trim()) return;
    setReviewItems([asFoodItem(manual)]);
  }, [manual, editingEntry, open]);
  useEffect(() => {
    if (!open) return;
    window.history.pushState({ dietroSheet: true }, "", window.location.pathname + window.location.search + "#log");
    const handleBack = () => onClose();
    window.addEventListener("popstate", handleBack);
    return () => window.removeEventListener("popstate", handleBack);
  }, [open, onClose]);
  if (!open) return null;
  const closeSheet = () => { if (window.location.hash === "#log") window.history.back(); else onClose(); };
  const callAi = async (mode: "text" | "image" | "label_ocr", input: string) => {
    setParsing(true); setMessage("");
    try {
      const response = await fetch("/api/ai-parse", {
        method: "POST", headers: { "Content-Type": "application/json", ...(preferences.useByok && aiKey.trim() ? { "X-User-AI-Key": aiKey.trim() } : {}) },
        body: JSON.stringify({ mode, input, mealType: activeMeal, provider: preferences.provider, model: mode === "text" ? preferences.model : undefined }),
      });
      const data = await response.json() as { items?: unknown; notes?: string; error?: string };
      if (!response.ok) throw new Error(data.error || "AI parsing failed. Check your provider settings.");
      const parsed = foodParseSchema.parse({ items: data.items, ...(data.notes ? { notes: data.notes } : {}) });
      setReviewItems((current) => [...current, ...toReviewItems(parsed)]);
      setAiNotes(parsed.notes || "");
      if (!parsed.items.length) setMessage("No food items were detected. Try a clearer description or log manually.");
      else setMessage(parsed.items.length + " " + (parsed.items.length === 1 ? "item" : "items") + " ready to review.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not parse this meal."); }
    finally { setParsing(false); }
  };
  const parseText = () => { if (text.trim()) void callAi("text", text.trim()); };
  const selectImage = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) { setMessage("Choose an image file."); return; }
    try { setImageData(await compressImage(file)); setImageName(file.name); setMessage("Image ready. Ask AI to identify the food."); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Image processing failed."); }
  };
  const addManual = () => {
    if (!manual.name.trim()) { setMessage("Add a food name first."); return; }
    const item = asFoodItem(manual);
    setReviewItems((current) => editingEntry ? [item] : [...current, item]);
    setMessage(editingEntry ? "Updated food details." : "Added to review.");
  };
  const selectSaved = (food: SavedFood) => { setReviewItems((current) => [...current, { ...food, id: crypto.randomUUID(), baseQuantity: food.quantity }]); setMessage(food.name + " added to review."); };
  const updateQuantity = (id: string, quantity: number) => setReviewItems((items) => items.map((item) => item.id === id ? scaleReviewItem(item, quantity) : item));
  const saveItems = async () => {
    if (!reviewItems.length) { setMessage("Add at least one food item."); return; }
    setSaving(true);
    try { await onSave(reviewItems.map(toFoodItem), activeMeal, editingEntry?.id); closeSheet(); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not save this meal."); }
    finally { setSaving(false); }
  };
  const changeManual = (key: keyof ManualDraft, value: string) => setManual((current) => ({ ...current, [key]: value }));
  return <div className="sheet-backdrop" role="presentation"><section className="nutrition-sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title"><div className="sheet-header"><button className="sheet-back-button" type="button" onClick={closeSheet}><ArrowLeft size={18} /> Back</button><div><span className="eyebrow">FOOD JOURNAL</span><h2 id="sheet-title">{editingEntry ? "Edit food" : "Log a meal"}</h2></div><button className="icon-button" type="button" aria-label="Close log" onClick={closeSheet}><X size={19} /></button></div>
    <div className="sheet-meal-select"><span>Adding to</span><label><select value={activeMeal} onChange={(event) => setActiveMeal(event.target.value as MealType)}>{MEALS.map((option) => <option key={option} value={option}>{option}</option>)}</select><ChevronDown size={14} /></label></div>
    <div className="sheet-tabs">{([{ id: "text", label: "AI text", icon: Sparkles }, { id: "photo", label: "Photo / label", icon: Camera }, { id: "manual", label: "Manual", icon: Utensils }, { id: "saved", label: "Saved", icon: Star }] as const).map((tab) => { const Icon = tab.icon; return <button type="button" key={tab.id} className={"sheet-tab " + (activeTab === tab.id ? "active" : "")} onClick={() => setActiveTab(tab.id)}><Icon size={15} /><span>{tab.label}</span></button>; })}</div>
    <div className="sheet-scroll">
      {activeTab === "text" && <div className="input-panel"><div className="panel-heading"><div><h3>Describe what you ate</h3><p>Everyday portions work best. Add cooking details when you can.</p></div><div className="ai-sparkle"><Sparkles size={17} /></div></div><textarea className="meal-textarea" rows={4} value={text} onChange={(event) => setText(event.target.value)} placeholder="2 boiled eggs, 2 roti, 1 bowl dal…" /><div className="prompt-chips">{["2 eggs + 2 toast", "1 katori rice, dal & sabzi", "1 banana + 250 ml milk"].map((example) => <button type="button" key={example} onClick={() => setText(example)}>{example}</button>)}</div><button type="button" className="primary-button full" disabled={parsing || !text.trim()} onClick={parseText}>{parsing ? "Reading your meal…" : "Review with AI"} <Sparkles size={16} /></button></div>}
      {activeTab === "photo" && <div className="input-panel"><div className="panel-heading"><div><h3>Show us your food</h3><p>Upload a meal photo or a nutrition label. Images are resized to WebP before parsing.</p></div><div className="ai-sparkle"><ScanText size={17} /></div></div><label className="photo-drop"><input type="file" accept="image/*" capture="environment" onChange={(event) => void selectImage(event.target.files?.[0])} /><Camera size={25} /><strong>{imageName || "Take a photo or choose an image"}</strong><span>JPG, PNG or WebP · compressed on-device</span></label>{imageData && <img className="photo-preview" src={imageData} alt="Selected food for nutrition analysis" />}<div className="photo-actions"><button type="button" className="secondary-button" disabled={parsing || !imageData} onClick={() => void callAi("image", imageData)}>Identify meal</button><button type="button" className="secondary-button" disabled={parsing || !imageData} onClick={() => void callAi("label_ocr", imageData)}>Read label</button></div></div>}
      {activeTab === "manual" && <div className="input-panel"><div className="panel-heading"><div><h3>Quick manual entry</h3><p>Enter the nutrition values from your pack or estimate them.</p></div><div className="ai-sparkle"><Utensils size={17} /></div></div><label className="field"><span>Food name</span><input value={manual.name} onChange={(event) => changeManual("name", event.target.value)} placeholder="e.g. Homemade roti" /></label><div className="field-grid two"><label className="field"><span>Quantity</span><input type="number" min="0.01" step="0.25" value={manual.quantity} onChange={(event) => changeManual("quantity", event.target.value)} /></label><label className="field"><span>Unit</span><select value={manual.unit} onChange={(event) => changeManual("unit", event.target.value)}>{["piece","roti","katori","bowl","plate","glass","scoop","slice","cup","g","ml"].map((unit) => <option value={unit} key={unit}>{unit}</option>)}</select></label><label className="field"><span>Approx. weight <small>g</small></span><input type="number" min="0" value={manual.gramsEstimate} onChange={(event) => changeManual("gramsEstimate", event.target.value)} /></label><label className="field"><span>Calories <small>kcal</small></span><input type="number" min="0" value={manual.calories} onChange={(event) => changeManual("calories", event.target.value)} /></label><label className="field"><span>Protein <small>g</small></span><input type="number" min="0" step="0.1" value={manual.proteinG} onChange={(event) => changeManual("proteinG", event.target.value)} /></label><label className="field"><span>Carbs <small>g</small></span><input type="number" min="0" step="0.1" value={manual.carbsG} onChange={(event) => changeManual("carbsG", event.target.value)} /></label><label className="field"><span>Fat <small>g</small></span><input type="number" min="0" step="0.1" value={manual.fatG} onChange={(event) => changeManual("fatG", event.target.value)} /></label><label className="field"><span>Fiber <small>g</small></span><input type="number" min="0" step="0.1" value={manual.fiberG} onChange={(event) => changeManual("fiberG", event.target.value)} /></label></div><button type="button" className="secondary-button full" onClick={addManual}><Plus size={16} /> Add to review</button></div>}
      {activeTab === "saved" && <div className="input-panel"><div className="panel-heading"><div><h3>Frequent foods</h3><p>Reuse foods you have saved from earlier logs.</p></div><Star size={17} className="muted-icon" /></div>{savedFoods.length ? <div className="saved-food-list">{savedFoods.map((food) => <button className="saved-food-row" type="button" key={food.id} onClick={() => selectSaved(food)}><span><strong>{food.name}</strong><small>{food.quantity} {food.unit} · {Math.round(food.gramsEstimate)}g</small></span><b>{Math.round(food.calories)} kcal</b><Plus size={16} /></button>)}</div> : <div className="empty-saved">No frequent foods yet. Save an item from the review card using the star.</div>}</div>}
      {message && <p className={message.includes("failed") || message.includes("Could not") || message.includes("No food") ? "form-error sheet-message" : "success-message sheet-message"}>{message}</p>}
      {aiNotes && <p className="ai-notes">{aiNotes}</p>}
      {reviewItems.length > 0 && <section className="review-section"><div className="section-heading"><div><span className="eyebrow">CHECK BEFORE SAVING</span><h3>Review & adjust <span className="review-count">{reviewItems.length}</span></h3></div><button type="button" className="text-button" onClick={() => setReviewItems([])}>Clear all</button></div>{reviewItems.map((item) => <ReviewCard key={item.id} item={item} onQuantity={(quantity) => updateQuantity(item.id, quantity)} onRemove={() => setReviewItems((current) => current.filter((entry) => entry.id !== item.id))} onSaveFrequent={() => void onSaveFrequent(toFoodItem(item))} />)}</section>}
    </div>
    <div className="sheet-footer"><div className="sheet-footer-summary"><span>{reviewItems.length} {reviewItems.length === 1 ? "food" : "foods"} selected</span><strong>{Math.round(reviewItems.reduce((sum, item) => sum + item.calories, 0)).toLocaleString("en-IN")} kcal</strong></div><button type="button" className="primary-button full save-meal-button" onClick={() => void saveItems()} disabled={saving || reviewItems.length === 0}>{saving ? "Saving…" : "Save to " + activeMeal} <Check size={17} /></button></div>
    </section></div>;
}
